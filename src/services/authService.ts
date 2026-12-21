import {
  GoogleAuthProvider,
  User,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  GOOGLE_WEB_OAUTH_CLIENT_ID,
  OperationType,
  SUPER_ADMIN_BOOTSTRAP_EMAIL,
  auth,
  db,
  handleFirestoreError,
  storage,
} from '../firebase/config';
import { isNativeAndroidApp } from '../utils/platform';
import { DEFAULT_AVATAR_URL } from '../assets/media';
import {
  AdminRoleDoc,
  NotificationPrefs,
  UserPrivateAccount,
  UserProfile,
  UserRole,
  VALIDATION_LIMITS,
  VirtualWallet,
} from '../types';

export { DEFAULT_AVATAR_URL };

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  registration: true,
  roomPublished: true,
  results: true,
  teamInvites: true,
  announcements: true,
  pushEnabled: false,
};

function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, '').slice(0, VALIDATION_LIMITS.USERNAME_MAX);
  if (cleaned.length >= VALIDATION_LIMITS.USERNAME_MIN) {
    return cleaned;
  }
  return `player_${Math.random().toString(36).slice(2, 8)}`;
}

export async function uploadAvatarFile(uid: string, file: File): Promise<string> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(file.name || '');
  if (!isImage) {
    throw new Error('Avatar must be PNG, JPEG, or WebP.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Avatar image must be 2MB or smaller.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const storageRef = ref(storage, `avatars/${uid}/profile_${Date.now()}.${ext}`);
  try {
    await Promise.race([
      uploadBytes(storageRef, file, { contentType: file.type || 'image/jpeg' }),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('Storage upload timed out')), 5000)
      ),
    ]);
    return await getDownloadURL(storageRef);
  } catch (err) {
    console.warn('Avatar upload error:', err);
    throw new Error('Could not upload avatar image right now. You can save your profile without changing the avatar.');
  }
}

const pendingRegistrationOverrides = new Map<
  string,
  {
    fullName?: string;
    username?: string;
    avatarUrl?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    promoCode?: string;
  }
>();

const pendingSignupGates = new Map<string, Promise<void>>();

const inFlightEnsureUser = new Map<
  string,
  Promise<{
    profile: UserProfile;
    privateAccount: UserPrivateAccount;
    wallet: VirtualWallet;
    effectiveRole: UserRole;
  }>
>();

export async function ensureUserDocuments(
  user: User,
  overrides?: {
    fullName?: string;
    username?: string;
    avatarUrl?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    promoCode?: string;
  }
): Promise<{
  profile: UserProfile;
  privateAccount: UserPrivateAccount;
  wallet: VirtualWallet;
  effectiveRole: UserRole;
}> {
  const emailKey = (user.email || '').trim().toLowerCase();
  if (!overrides && emailKey && pendingSignupGates.has(emailKey)) {
    try {
      await pendingSignupGates.get(emailKey);
    } catch {
      // Proceed even if signup gate rejected
    }
  }

  const existingTask = inFlightEnsureUser.get(user.uid);
  if (existingTask && !overrides) {
    return existingTask;
  }

  const task = ensureUserDocumentsInternal(user, overrides).finally(() => {
    if (inFlightEnsureUser.get(user.uid) === task) {
      inFlightEnsureUser.delete(user.uid);
    }
  });
  inFlightEnsureUser.set(user.uid, task);
  return task;
}

async function ensureUserDocumentsInternal(
  user: User,
  overrides?: {
    fullName?: string;
    username?: string;
    avatarUrl?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    promoCode?: string;
  }
): Promise<{
  profile: UserProfile;
  privateAccount: UserPrivateAccount;
  wallet: VirtualWallet;
  effectiveRole: UserRole;
}> {
  const uid = user.uid;
  const userDocRef = doc(db, 'users', uid);
  const privateDocRef = doc(db, 'users', uid, 'private', 'account');
  const walletDocRef = doc(db, 'virtualWallets', uid);
  const adminDocRef = doc(db, 'admins', uid);

  let existingProfile: UserProfile | null = null;
  try {
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      existingProfile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const isBootstrapSuperAdmin =
    user.email?.toLowerCase() === SUPER_ADMIN_BOOTSTRAP_EMAIL.toLowerCase() &&
    user.emailVerified;

  const emailKey = (user.email || '').trim().toLowerCase();
  const effectiveOverrides =
    overrides || (emailKey ? pendingRegistrationOverrides.get(emailKey) : undefined);
  if (emailKey && pendingRegistrationOverrides.has(emailKey)) {
    pendingRegistrationOverrides.delete(emailKey);
  }

  const resolvedEmail = (
    user.email && user.email.trim().length >= 3 ? user.email.trim() : `${uid.slice(0, 8)}@clutchzone.local`
  ).slice(0, 254);

  if (!existingProfile) {
    const rawName = (effectiveOverrides?.fullName || user.displayName || 'CLUTCHZONE Player').trim();
    const fullName = rawName.slice(0, VALIDATION_LIMITS.FULL_NAME_MAX) || 'CLUTCHZONE Player';
    const rawUsername =
      effectiveOverrides?.username ||
      (user.email ? user.email.split('@')[0] : '') ||
      `player_${uid.slice(0, 6)}`;
    const username = sanitizeUsername(rawUsername);
    const avatarUrl = (effectiveOverrides?.avatarUrl || user.photoURL || DEFAULT_AVATAR_URL).slice(0, 2048);

    const newProfilePayload = {
      uid,
      fullName: fullName.length >= 2 ? fullName : 'CLUTCHZONE Player',
      username,
      avatarUrl,
      freeFireIgn: '',
      freeFireUid: '',
      role: (isBootstrapSuperAdmin ? 'super_admin' : 'player') as UserRole,
      status: 'active' as const,
      stats: {
        totalTournaments: 0,
        totalMatches: 0,
        totalKills: 0,
        totalWins: 0,
        totalPoints: 0,
      },
      achievements: ['Founding Competitor'],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userDocRef, newProfilePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
    }

    try {
      const privatePayload: Record<string, unknown> = {
        uid,
        email: resolvedEmail,
        emailVerified: Boolean(user.emailVerified),
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        updatedAt: serverTimestamp(),
      };
      if (effectiveOverrides?.firstName) {
        privatePayload.firstName = effectiveOverrides.firstName.trim().slice(0, 50);
      }
      if (effectiveOverrides?.lastName) {
        privatePayload.lastName = effectiveOverrides.lastName.trim().slice(0, 50);
      }
      if (effectiveOverrides?.phone) {
        privatePayload.phone = effectiveOverrides.phone.trim().slice(0, 20);
      }
      if (effectiveOverrides?.promoCode) {
        privatePayload.promoCode = effectiveOverrides.promoCode.trim().toUpperCase().slice(0, 40);
      }
      await setDoc(privateDocRef, privatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/private/account`);
    }

    try {
      await setDoc(walletDocRef, {
        userId: uid,
        availablePoints: 0,
        earnedPoints: 0,
        spentPoints: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `virtualWallets/${uid}`);
    }

    if (isBootstrapSuperAdmin) {
      try {
        await setDoc(adminDocRef, {
          uid,
          email: (user.email || '').slice(0, 254),
          role: 'super_admin',
          assignedBy: uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `admins/${uid}`);
      }
    }

    const freshProfileSnap = await getDoc(userDocRef);
    const freshPrivateSnap = await getDoc(privateDocRef);
    const freshWalletSnap = await getDoc(walletDocRef);
    existingProfile = freshProfileSnap.data() as UserProfile;
    const privateAccount = freshPrivateSnap.data() as UserPrivateAccount;
    const wallet: VirtualWallet = freshWalletSnap.exists()
      ? (freshWalletSnap.data() as VirtualWallet)
      : {
          userId: uid,
          availablePoints: 0,
          earnedPoints: 0,
          spentPoints: 0,
          updatedAt: Timestamp.now(),
        };
    return {
      profile: existingProfile,
      privateAccount,
      wallet,
      effectiveRole: isBootstrapSuperAdmin ? 'super_admin' : existingProfile.role,
    };
  }

  // Hydrate private account & authoritative admin role
  let privateAccount: UserPrivateAccount;
  try {
    const privSnap = await getDoc(privateDocRef);
    if (!privSnap.exists()) {
      await setDoc(privateDocRef, {
        uid,
        email: resolvedEmail,
        emailVerified: Boolean(user.emailVerified),
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        updatedAt: serverTimestamp(),
      });
      privateAccount = (await getDoc(privateDocRef)).data() as UserPrivateAccount;
    } else {
      privateAccount = privSnap.data() as UserPrivateAccount;
      if (privateAccount.emailVerified !== Boolean(user.emailVerified)) {
        await updateDoc(privateDocRef, {
          emailVerified: Boolean(user.emailVerified),
          updatedAt: serverTimestamp(),
        });
        privateAccount.emailVerified = Boolean(user.emailVerified);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}/private/account`);
  }

  // Ensure wallet doc exists and capture it
  let wallet: VirtualWallet = {
    userId: uid,
    availablePoints: 0,
    earnedPoints: 0,
    spentPoints: 0,
    updatedAt: Timestamp.now(),
  };
  try {
    const wSnap = await getDoc(walletDocRef);
    if (!wSnap.exists()) {
      await setDoc(walletDocRef, {
        userId: uid,
        availablePoints: 0,
        earnedPoints: 0,
        spentPoints: 0,
        updatedAt: serverTimestamp(),
      });
      const createdSnap = await getDoc(walletDocRef);
      if (createdSnap.exists()) {
        wallet = createdSnap.data() as VirtualWallet;
      }
    } else {
      wallet = wSnap.data() as VirtualWallet;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `virtualWallets/${uid}`);
  }

  // Check authoritative /admins/{uid}
  let effectiveRole: UserRole = existingProfile.role;
  if (isBootstrapSuperAdmin) {
    effectiveRole = 'super_admin';
    try {
      const aSnap = await getDoc(adminDocRef);
      if (!aSnap.exists()) {
        await setDoc(adminDocRef, {
          uid,
          email: (user.email || '').slice(0, 254),
          role: 'super_admin',
          assignedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore if rules forbid when not verified
    }
  } else {
    try {
      const aSnap = await getDoc(adminDocRef);
      if (aSnap.exists()) {
        const adminData = aSnap.data() as AdminRoleDoc;
        effectiveRole = adminData.role;
      } else {
        effectiveRole = 'player';
      }
    } catch {
      effectiveRole = 'player';
    }
  }

  return { profile: existingProfile, privateAccount, wallet, effectiveRole };
}

interface NativeGoogleAuthPlugin {
  initialize: (options: {
    clientId: string;
    scopes: string[];
    grantOfflineAccess: boolean;
  }) => Promise<void>;
  signIn: () => Promise<{
    idToken?: string;
    authentication?: {
      idToken?: string;
      accessToken?: string;
    };
  }>;
  signOut?: () => Promise<void>;
}

function getNativeGoogleAuthPlugin(): NativeGoogleAuthPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { GoogleAuth?: NativeGoogleAuthPlugin } };
    }
  ).Capacitor;
  return cap?.Plugins?.GoogleAuth ?? null;
}

async function loginWithGoogleNative(): Promise<User> {
  const googleAuth = getNativeGoogleAuthPlugin();
  if (!googleAuth) {
    throw new Error('native/google-plugin-missing');
  }

  try {
    await googleAuth.initialize({
      clientId: GOOGLE_WEB_OAUTH_CLIENT_ID,
      scopes: ['profile', 'email'],
      grantOfflineAccess: false,
    });
    const googleUser = await googleAuth.signIn();
    const idToken = (googleUser?.authentication?.idToken || googleUser?.idToken || '').trim();
    if (!idToken) {
      throw new Error('native/google-missing-token');
    }

    const credential = GoogleAuthProvider.credential(idToken);
    const cred = await signInWithCredential(auth, credential);
    await ensureUserDocuments(cred.user);
    return cred.user;
  } catch (err) {
    const rawCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    const rawMessage = err instanceof Error ? err.message : String(err);

    if (rawCode === 'auth/invalid-credential' || rawCode === 'auth/invalid-id-token') {
      throw new Error('native/google-invalid-token');
    }
    if (rawCode.startsWith('auth/') || rawMessage.startsWith('native/') || rawMessage.startsWith('auth/')) {
      throw err;
    }
    console.error('Native Google Sign-In failed:', { code: rawCode, message: rawMessage });
    if (rawCode === '12501' || /cancel/i.test(rawMessage)) {
      throw new Error('native/google-signin-cancelled');
    }
    if (
      rawCode === '10' ||
      /developer_error|apiexception:\s*10\b|status(?:\s*code)?[:=\s]*10\b/i.test(rawMessage)
    ) {
      throw new Error('native/google-signin-sha1');
    }
    if (rawCode === '7' || /network/i.test(rawMessage)) {
      throw new Error('auth/network-request-failed');
    }
    if (rawCode === '12500' || rawCode === '12502' || /play services/i.test(rawMessage)) {
      throw new Error('native/google-signin-failed');
    }
    throw err;
  }
}

export async function loginWithGoogle(): Promise<User> {
  if (isNativeAndroidApp()) {
    return loginWithGoogleNative();
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  await ensureUserDocuments(cred.user);
  return cred.user;
}

export async function registerWithEmail(params: {
  fullName: string;
  username: string;
  email: string;
  password: string;
  avatarFile?: File | null;
}): Promise<User> {
  const cleanFullName = params.fullName.trim();
  const cleanUsername = params.username.trim();
  if (
    cleanFullName.length < VALIDATION_LIMITS.FULL_NAME_MIN ||
    cleanFullName.length > VALIDATION_LIMITS.FULL_NAME_MAX
  ) {
    throw new Error('Full name must be between 2 and 80 characters.');
  }
  if (
    cleanUsername.length < VALIDATION_LIMITS.USERNAME_MIN ||
    cleanUsername.length > VALIDATION_LIMITS.USERNAME_MAX ||
    !VALIDATION_LIMITS.USERNAME_PATTERN.test(cleanUsername)
  ) {
    throw new Error('Username must be 3-32 characters using letters, numbers, or underscores.');
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  pendingRegistrationOverrides.set(normalizedEmail, {
    fullName: cleanFullName,
    username: cleanUsername,
  });

  let releaseGate!: () => void;
  const gatePromise = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  pendingSignupGates.set(normalizedEmail, gatePromise);

  try {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    let avatarUrl = DEFAULT_AVATAR_URL;
    if (params.avatarFile) {
      try {
        avatarUrl = await uploadAvatarFile(cred.user.uid, params.avatarFile);
      } catch (uploadErr) {
        console.warn('Avatar upload skipped:', uploadErr);
      }
    }
    pendingRegistrationOverrides.set(normalizedEmail, {
      fullName: cleanFullName,
      username: cleanUsername,
      avatarUrl,
    });
    await updateProfile(cred.user, { displayName: cleanFullName, photoURL: avatarUrl });
    await sendEmailVerification(cred.user);
    releaseGate();
    pendingSignupGates.delete(normalizedEmail);

    await ensureUserDocuments(cred.user, {
      fullName: cleanFullName,
      username: cleanUsername,
      avatarUrl,
    });
    return cred.user;
  } finally {
    releaseGate();
    pendingSignupGates.delete(normalizedEmail);
    pendingRegistrationOverrides.delete(normalizedEmail);
  }
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await ensureUserDocuments(cred.user);
  return cred.user;
}

export async function checkUsernameAvailability(username: string): Promise<boolean> {
  const clean = username.trim();
  if (
    clean.length < VALIDATION_LIMITS.USERNAME_MIN ||
    clean.length > VALIDATION_LIMITS.USERNAME_MAX ||
    !VALIDATION_LIMITS.USERNAME_PATTERN.test(clean)
  ) {
    return false;
  }
  const snap = await getDoc(doc(db, 'usernames', clean.toLowerCase()));
  return !snap.exists();
}

export async function validatePromoCode(code: string): Promise<{
  valid: boolean;
  message: string;
  code?: string;
  description?: string;
}> {
  const clean = code.trim().toUpperCase();
  if (!clean || clean.length < 2 || clean.length > 40 || !/^[A-Z0-9_-]+$/.test(clean)) {
    return { valid: false, message: 'Enter a valid promo code (letters, numbers, _ or -).' };
  }
  try {
    const snap = await getDoc(doc(db, 'promoCodes', clean));
    if (!snap.exists()) {
      return { valid: false, message: 'Invalid or unavailable promo code.' };
    }
    const data = snap.data() as { code?: string; description?: string; active?: boolean };
    if (!data.active) {
      return { valid: false, message: 'This promo code is no longer active.' };
    }
    return {
      valid: true,
      code: data.code || clean,
      description: data.description,
      message: data.description ? `Applied: ${data.description}` : `Promo code ${clean} applied.`,
    };
  } catch (err) {
    console.warn('Promo code validation failed:', err);
    return { valid: false, message: 'Could not verify promo code right now.' };
  }
}

export async function registerWithUsernamePassword(params: {
  firstName: string;
  lastName: string;
  username: string;
  phone: string;
  password: string;
  promoCode?: string;
}): Promise<User> {
  const cleanFirstName = params.firstName.trim();
  const cleanLastName = params.lastName.trim();
  const cleanUsername = params.username.trim();
  const cleanPhone = params.phone.trim();
  const cleanPromo = (params.promoCode || '').trim().toUpperCase();

  if (cleanFirstName.length < 1 || cleanFirstName.length > 50) {
    throw new Error('First name must be between 1 and 50 characters.');
  }
  if (cleanLastName.length < 1 || cleanLastName.length > 50) {
    throw new Error('Last name must be between 1 and 50 characters.');
  }
  if (
    cleanUsername.length < VALIDATION_LIMITS.USERNAME_MIN ||
    cleanUsername.length > VALIDATION_LIMITS.USERNAME_MAX ||
    !VALIDATION_LIMITS.USERNAME_PATTERN.test(cleanUsername)
  ) {
    throw new Error('Username must be 3-32 characters using letters, numbers, or underscores.');
  }
  const phoneDigits = cleanPhone.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    throw new Error('Enter a valid phone number (10-15 digits).');
  }
  if (params.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  let verifiedPromo = '';
  if (cleanPromo) {
    const promoResult = await validatePromoCode(cleanPromo);
    if (!promoResult.valid) {
      throw new Error(promoResult.message);
    }
    verifiedPromo = promoResult.code || cleanPromo;
  }

  const available = await checkUsernameAvailability(cleanUsername);
  if (!available) {
    throw new Error('That username is already taken. Please choose another.');
  }

  const usernameLower = cleanUsername.toLowerCase();
  const syntheticEmail = `${usernameLower}@users.clutchzone.app`;
  const fullName = `${cleanFirstName} ${cleanLastName}`.trim().slice(0, VALIDATION_LIMITS.FULL_NAME_MAX);

  pendingRegistrationOverrides.set(syntheticEmail, {
    fullName,
    username: cleanUsername,
    firstName: cleanFirstName,
    lastName: cleanLastName,
    phone: cleanPhone,
    promoCode: verifiedPromo || undefined,
  });

  let releaseGate!: () => void;
  const gatePromise = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  pendingSignupGates.set(syntheticEmail, gatePromise);

  try {
    const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, params.password);
    await updateProfile(cred.user, {
      displayName: fullName,
      photoURL: DEFAULT_AVATAR_URL,
    });

    await setDoc(doc(db, 'usernames', usernameLower), {
      uid: cred.user.uid,
      username: cleanUsername,
      createdAt: serverTimestamp(),
    });

    releaseGate();
    pendingSignupGates.delete(syntheticEmail);

    await ensureUserDocuments(cred.user, {
      fullName,
      username: cleanUsername,
      avatarUrl: DEFAULT_AVATAR_URL,
      firstName: cleanFirstName,
      lastName: cleanLastName,
      phone: cleanPhone,
      promoCode: verifiedPromo || undefined,
    });
    return cred.user;
  } finally {
    releaseGate();
    pendingSignupGates.delete(syntheticEmail);
    pendingRegistrationOverrides.delete(syntheticEmail);
  }
}

export async function logoutUser(): Promise<void> {
  if (typeof window !== 'undefined' && window.sessionStorage) {
    Object.keys(window.sessionStorage).forEach((key) => {
      if (key.startsWith('clutchzone_notif_prompt_dismissed_') || key.startsWith('aexvora_notif_prompt_dismissed_')) {
        window.sessionStorage.removeItem(key);
      }
    });
  }
  if (isNativeAndroidApp()) {
    try {
      await getNativeGoogleAuthPlugin()?.signOut?.();
    } catch {
      // Ignore native Google sign-out errors
    }
  }
  await signOut(auth);
}

export async function sendForgotPasswordEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function completePasswordReset(oobCode: string, newPassword: string): Promise<void> {
  await confirmPasswordReset(auth, oobCode, newPassword);
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No authenticated user.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshAuthUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  return auth.currentUser;
}

export async function updatePlayerProfile(
  uid: string,
  updates: {
    fullName: string;
    username: string;
    freeFireIgn: string;
    freeFireUid: string;
    avatarUrl?: string;
  }
): Promise<void> {
  const fullName = updates.fullName.trim();
  const username = updates.username.trim();
  const freeFireIgn = updates.freeFireIgn.trim();
  const freeFireUid = updates.freeFireUid.trim();

  if (
    fullName.length < VALIDATION_LIMITS.FULL_NAME_MIN ||
    fullName.length > VALIDATION_LIMITS.FULL_NAME_MAX
  ) {
    throw new Error('Full name must be 2-80 characters.');
  }
  if (
    username.length < VALIDATION_LIMITS.USERNAME_MIN ||
    username.length > VALIDATION_LIMITS.USERNAME_MAX ||
    !VALIDATION_LIMITS.USERNAME_PATTERN.test(username)
  ) {
    throw new Error('Username must be 3-32 alphanumeric/underscore characters.');
  }
  if (freeFireIgn.length > VALIDATION_LIMITS.FF_IGN_MAX) {
    throw new Error('Free Fire IGN must be 40 characters or fewer.');
  }
  if (freeFireUid.length > VALIDATION_LIMITS.FF_UID_MAX) {
    throw new Error('Free Fire UID must be 24 characters or fewer.');
  }

  const payload: Record<string, unknown> = {
    fullName,
    username,
    freeFireIgn,
    freeFireUid,
    updatedAt: serverTimestamp(),
  };
  if (updates.avatarUrl) {
    payload.avatarUrl = updates.avatarUrl.slice(0, 2048);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updatePlayerFreeFireId(
  uid: string,
  freeFireIgn: string,
  freeFireUid: string
): Promise<void> {
  const cleanIgn = freeFireIgn.trim();
  const cleanUid = freeFireUid.trim();

  if (cleanIgn.length < 2 || cleanIgn.length > VALIDATION_LIMITS.FF_IGN_MAX) {
    throw new Error('Free Fire Username (IGN) must be 2–40 characters.');
  }
  if (cleanUid.length < 5 || cleanUid.length > VALIDATION_LIMITS.FF_UID_MAX) {
    throw new Error('Free Fire UID must be 5–24 characters.');
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      freeFireIgn: cleanIgn,
      freeFireUid: cleanUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateNotificationPrefs(
  uid: string,
  prefs: NotificationPrefs
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      notificationPrefs: prefs,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/account`);
  }
}

export async function getUserProfileById(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function searchActivePlayers(searchTerm: string): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('status', '==', 'active'),
      limit(40)
    );
    const snap = await getDocs(q);
    const term = searchTerm.trim().toLowerCase();
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter(
        (u) =>
          !term ||
          u.username.toLowerCase().includes(term) ||
          u.fullName.toLowerCase().includes(term) ||
          (u.freeFireIgn || '').toLowerCase().includes(term)
      );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}
