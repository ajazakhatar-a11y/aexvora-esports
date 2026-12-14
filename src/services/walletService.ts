import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { OperationType, auth, db, handleFirestoreError, storage } from '../firebase/config';
import {
  PaymentSettings,
  VirtualWallet,
  WalletTopupRequest,
  WalletTransaction,
  WalletWithdrawalRequest,
} from '../types';
import { formatRupees } from '../utils/format';
import { adminSendNotification } from './notificationService';

export const DEFAULT_PHONEPE_QR_URL =
  '/assets/aistudio/MY_QR_PAGE_AccountQRCodeIndian_Bank_-_5575_DARK_THEME_f231c55d.png';
export const DEFAULT_PHONEPE_MERCHANT = 'Mrs Nurasa Khatoon';
export const DEFAULT_PHONEPE_NOTE =
  'Scan & pay via PhonePe App, then enter your 12-digit UTR below.';

export function buildDefaultPhonePeConfig(): PaymentSettings {
  return {
    id: 'phonepe',
    qrImageUrl: DEFAULT_PHONEPE_QR_URL,
    merchantName: DEFAULT_PHONEPE_MERCHANT,
    note: DEFAULT_PHONEPE_NOTE,
    enabled: true,
    updatedBy: 'owner',
    updatedAt: Timestamp.now(),
  };
}

export function isSafeImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length < 10 || trimmed.length > 250000) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/src/assets/') ||
    /^\/assets\/aistudio\/[a-zA-Z0-9_./-]+$/.test(trimmed) ||
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  );
}

export function isExternalHttpsUrl(url?: string | null): boolean {
  return typeof url === 'string' && url.trim().startsWith('https://');
}

async function compressImageToCompactDataUrl(
  file: File,
  maxDimension: number,
  quality: number,
  maxChars: number
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read image file.'));
      el.src = objectUrl;
    });

    const attempts: Array<[number, number]> = [
      [maxDimension, quality],
      [Math.min(520, maxDimension), 0.62],
      [Math.min(400, maxDimension), 0.5],
      [320, 0.42],
    ];

    for (const [dim, q] of attempts) {
      const scale = Math.min(1, dim / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Image processing unavailable in this browser.');
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const webpUrl = canvas.toDataURL('image/webp', q);
      if (webpUrl.startsWith('data:image/webp;base64,') && webpUrl.length <= maxChars) {
        return webpUrl;
      }
      const jpegUrl = canvas.toDataURL('image/jpeg', q);
      if (jpegUrl.length <= maxChars) {
        return jpegUrl;
      }
    }

    throw new Error('Image is too large after compression. Please choose a smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function withUploadTimeout<T>(promise: Promise<T>, ms = 5000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Storage upload timed out')), ms)
    ),
  ]);
}

function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(file.name);
}

export async function uploadPhonePeQrFile(file: File): Promise<string> {
  if (!isSupportedImageFile(file)) {
    throw new Error('QR Scanner image must be an image file (PNG, JPEG, or WebP).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('QR Scanner image must be 5MB or smaller.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
  try {
    const storageRef = ref(storage, `paymentQr/phonepe_qr_${Date.now()}.${ext}`);
    await withUploadTimeout(
      uploadBytes(storageRef, file, { contentType: file.type || 'image/png' })
    );
    return await withUploadTimeout(getDownloadURL(storageRef));
  } catch {
    // Fallback to compact crisp QR data URL if Firebase Storage bucket rules are not yet deployed
    return compressImageToCompactDataUrl(file, 520, 0.88, 220000);
  }
}

export async function uploadDepositProofFile(
  uid: string,
  requestId: string,
  file: File
): Promise<string> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Payment screenshot must be an image file (PNG, JPEG, or WebP).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Payment screenshot must be 5MB or smaller.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  try {
    const storageRef = ref(storage, `depositProofs/${uid}/${requestId}_${Date.now()}.${ext}`);
    await withUploadTimeout(
      uploadBytes(storageRef, file, { contentType: file.type || 'image/jpeg' })
    );
    return await withUploadTimeout(getDownloadURL(storageRef));
  } catch {
    return compressImageToCompactDataUrl(file, 640, 0.72, 180000);
  }
}

export async function getPhonePeConfig(): Promise<PaymentSettings> {
  try {
    const snap = await getDoc(doc(db, 'paymentSettings', 'phonepe'));
    return snap.exists() ? (snap.data() as PaymentSettings) : buildDefaultPhonePeConfig();
  } catch {
    return buildDefaultPhonePeConfig();
  }
}

export function subscribePhonePeConfig(onData: (cfg: PaymentSettings) => void): () => void {
  return onSnapshot(
    doc(db, 'paymentSettings', 'phonepe'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as PaymentSettings) : buildDefaultPhonePeConfig());
    },
    () => {
      onData(buildDefaultPhonePeConfig());
    }
  );
}

export function subscribeUserWallet(
  uid: string,
  onData: (wallet: VirtualWallet | null) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'virtualWallets', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as VirtualWallet) : null);
    },
    (err) => {
      if (auth.currentUser) {
        console.warn(`Wallet subscription error (virtualWallets/${uid}):`, err);
      }
      onError?.(err);
    }
  );
}

export function subscribeUserWalletTransactions(
  uid: string,
  onData: (items: WalletTransaction[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'walletTransactions'),
    where('userId', '==', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as WalletTransaction)
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (err) => {
      if (auth.currentUser) {
        console.warn('Wallet transactions subscription error:', err);
      }
      onError?.(err);
    }
  );
}

export function subscribeUserTopupRequests(
  uid: string,
  onData: (items: WalletTopupRequest[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'walletTopupRequests'),
    where('userId', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as WalletTopupRequest)
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (err) => {
      if (auth.currentUser) {
        console.warn('Top-up requests subscription error:', err);
      }
      onError?.(err);
    }
  );
}

export function subscribeUserWithdrawalRequests(
  uid: string,
  onData: (items: WalletWithdrawalRequest[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'walletWithdrawalRequests'),
    where('userId', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as WalletWithdrawalRequest)
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (err) => {
      if (auth.currentUser) {
        console.warn('Withdrawal requests subscription error:', err);
      }
      onError?.(err);
    }
  );
}

export function subscribeAllTopupRequests(
  onData: (items: WalletTopupRequest[]) => void,
  maxCount = 80,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'walletTopupRequests'),
    orderBy('createdAt', 'desc'),
    limit(maxCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as WalletTopupRequest));
    },
    (err) => {
      if (auth.currentUser) {
        console.warn('Admin top-up subscription error:', err);
      }
      onError?.(err);
    }
  );
}

export function subscribeAllWithdrawalRequests(
  onData: (items: WalletWithdrawalRequest[]) => void,
  maxCount = 80,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'walletWithdrawalRequests'),
    orderBy('createdAt', 'desc'),
    limit(maxCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as WalletWithdrawalRequest));
    },
    (err) => {
      if (auth.currentUser) {
        console.warn('Admin withdrawal subscription error:', err);
      }
      onError?.(err);
    }
  );
}

export async function savePhonePeConfig(params: {
  superAdminUid: string;
  qrImageUrl: string;
  upiId?: string;
  merchantName: string;
  note?: string;
  enabled: boolean;
}): Promise<void> {
  const cleanUrl = params.qrImageUrl.trim();
  const cleanName = params.merchantName.trim().slice(0, 80);
  const cleanUpi = (params.upiId || '').trim().slice(0, 100);
  const cleanNote = (params.note || '').trim().slice(0, 300);

  if (cleanName.length < 2) {
    throw new Error('Merchant / receiver name must be at least 2 characters.');
  }
  if (!isSafeImageUrl(cleanUrl)) {
    throw new Error('Please upload a valid QR scanner image or provide a valid HTTPS image URL.');
  }

  const payload: Record<string, unknown> = {
    id: 'phonepe',
    qrImageUrl: cleanUrl,
    merchantName: cleanName,
    enabled: Boolean(params.enabled),
    updatedBy: params.superAdminUid,
    updatedAt: serverTimestamp(),
  };
  if (cleanUpi) payload.upiId = cleanUpi;
  if (cleanNote) payload.note = cleanNote;

  try {
    await setDoc(doc(db, 'paymentSettings', 'phonepe'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'paymentSettings/phonepe');
  }
}

export async function deletePhonePeConfig(superAdminUid = 'owner'): Promise<void> {
  try {
    await setDoc(doc(db, 'paymentSettings', 'phonepe'), {
      id: 'phonepe',
      qrImageUrl: DEFAULT_PHONEPE_QR_URL,
      merchantName: DEFAULT_PHONEPE_MERCHANT,
      note: DEFAULT_PHONEPE_NOTE,
      enabled: false,
      updatedBy: superAdminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'paymentSettings/phonepe');
  }
}

export async function submitWalletTopupRequest(params: {
  userId: string;
  username: string;
  amount: number;
  utrNumber: string;
  note?: string;
  screenshotFile?: File | null;
}): Promise<string> {
  const cleanAmount = Math.trunc(Number(params.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1 || cleanAmount > 50000) {
    throw new Error('Amount must be between ₹1 and ₹50,000.');
  }

  const cleanUtr = params.utrNumber.trim().toUpperCase().replace(/\s+/g, '');
  if (cleanUtr.length < 6 || cleanUtr.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cleanUtr)) {
    throw new Error('Enter a valid UTR / Transaction ID (6-64 letters or numbers).');
  }

  const requestId = `utr_${cleanUtr.toLowerCase()}`;
  const reqRef = doc(db, 'walletTopupRequests', requestId);

  // Prevent duplicate submission for the same UTR
  try {
    const existing = await getDoc(reqRef);
    if (existing.exists()) {
      throw new Error('This UTR / Transaction ID has already been submitted.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already been submitted')) {
      throw err;
    }
    if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
      throw new Error('This UTR / Transaction ID has already been submitted.');
    }
  }

  let screenshotUrl = '';
  if (params.screenshotFile) {
    screenshotUrl = await uploadDepositProofFile(params.userId, requestId, params.screenshotFile);
  }

  const payload: Record<string, unknown> = {
    id: requestId,
    userId: params.userId,
    username: (params.username || 'player').trim().slice(0, 32) || 'player',
    amount: cleanAmount,
    utrNumber: cleanUtr,
    status: 'pending',
    createdAt: serverTimestamp(),
  };

  if (screenshotUrl) {
    payload.screenshotUrl = screenshotUrl;
  }
  const cleanNote = (params.note || '').trim().slice(0, 200);
  if (cleanNote) {
    payload.note = cleanNote;
  }

  try {
    await setDoc(reqRef, payload);
    return requestId;
  } catch (err) {
    if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
      throw new Error('Could not submit request. Verify your email or ensure this UTR was not already used.');
    }
    handleFirestoreError(err, OperationType.CREATE, `walletTopupRequests/${requestId}`);
  }
}

export async function listUserTopupRequests(uid: string): Promise<WalletTopupRequest[]> {
  try {
    const q = query(
      collection(db, 'walletTopupRequests'),
      where('userId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as WalletTopupRequest)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletTopupRequests');
  }
}

export async function superAdminListTopupRequests(maxCount = 80): Promise<WalletTopupRequest[]> {
  try {
    const q = query(
      collection(db, 'walletTopupRequests'),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WalletTopupRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletTopupRequests');
  }
}

export async function superAdminReviewTopupRequest(params: {
  request: WalletTopupRequest;
  decision: 'approved' | 'rejected';
  superAdminUid: string;
  rejectionReason?: string;
}): Promise<number | null> {
  const reqRef = doc(db, 'walletTopupRequests', params.request.id);
  const walletRef = doc(db, 'virtualWallets', params.request.userId);
  const txId = `topup_${params.request.id}`;
  const txRef = doc(db, 'walletTransactions', txId);

  let updatedBalance: number | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Top-up request not found.');
      }
      const reqData = reqSnap.data() as WalletTopupRequest;
      if (reqData.status !== 'pending') {
        throw new Error('This request has already been processed.');
      }

      if (params.decision === 'approved') {
        const wSnap = await tx.get(walletRef);
        const current: VirtualWallet = wSnap.exists()
          ? (wSnap.data() as VirtualWallet)
          : {
              userId: reqData.userId,
              availablePoints: 0,
              earnedPoints: 0,
              spentPoints: 0,
              updatedAt: serverTimestamp() as never,
            };

        const nextAvailable = current.availablePoints + reqData.amount;
        const nextEarned = current.earnedPoints + reqData.amount;

        tx.set(walletRef, {
          userId: reqData.userId,
          availablePoints: nextAvailable,
          earnedPoints: nextEarned,
          spentPoints: current.spentPoints,
          lastTransactionId: txId,
          updatedAt: serverTimestamp(),
        });

        tx.set(txRef, {
          id: txId,
          userId: reqData.userId,
          type: 'deposit',
          amount: reqData.amount,
          balanceAfter: nextAvailable,
          description: `PhonePe Wallet Add (UTR: ${reqData.utrNumber})`.slice(0, 240),
          referenceId: reqData.utrNumber.slice(0, 128),
          createdBy: params.superAdminUid,
          createdAt: serverTimestamp(),
        });

        tx.update(reqRef, {
          status: 'approved',
          reviewedBy: params.superAdminUid,
          reviewedAt: serverTimestamp(),
        });

        updatedBalance = nextAvailable;
      } else {
        const cleanReason =
          (params.rejectionReason || '').trim().slice(0, 300) ||
          'Payment could not be verified on PhonePe.';
        tx.update(reqRef, {
          status: 'rejected',
          rejectionReason: cleanReason,
          reviewedBy: params.superAdminUid,
          reviewedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `walletTopupRequests/${params.request.id}`);
  }

  try {
    await adminSendNotification({
      userId: params.request.userId,
      type: 'wallet_topup',
      title:
        params.decision === 'approved'
          ? `Wallet Credited: ${formatRupees(params.request.amount)}`
          : 'Wallet Top-Up Rejected',
      message:
        params.decision === 'approved'
          ? `Your PhonePe payment (UTR: ${params.request.utrNumber}) was verified and ${formatRupees(params.request.amount)} was added to your wallet.`
          : `Your PhonePe request for ${formatRupees(params.request.amount)} (UTR: ${params.request.utrNumber}) was rejected. ${params.rejectionReason || ''}`.trim(),
      link: '/wallet',
    });
  } catch {
    // Do not fail completed transaction if notification write fails
  }

  return updatedBalance;
}

export async function submitWithdrawalRequest(params: {
  userId: string;
  username: string;
  amount: number;
  upiId: string;
  accountName?: string;
  availableBalance: number;
}): Promise<string> {
  const cleanAmount = Math.trunc(Number(params.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 10 || cleanAmount > 50000) {
    throw new Error('Withdrawal amount must be between ₹10 and ₹50,000.');
  }
  if (cleanAmount > params.availableBalance) {
    throw new Error('Insufficient wallet balance for this withdrawal.');
  }

  const cleanUpi = params.upiId.trim();
  if (
    cleanUpi.length < 3 ||
    cleanUpi.length > 100 ||
    !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(cleanUpi)
  ) {
    throw new Error('Enter a valid UPI ID without spaces (e.g. name@ybl).');
  }

  // Prevent over-requesting beyond available balance minus already pending withdrawals
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, 'walletWithdrawalRequests'),
        where('userId', '==', params.userId),
        limit(30)
      )
    );
    const pendingSum = existingSnap.docs
      .map((d) => d.data() as WalletWithdrawalRequest)
      .filter((r) => r.status === 'pending')
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const withdrawable = Math.max(0, params.availableBalance - pendingSum);
    if (cleanAmount > withdrawable) {
      throw new Error(
        pendingSum > 0
          ? `You already have ${formatRupees(pendingSum)} in pending withdrawals. Maximum withdrawable now is ${formatRupees(withdrawable)}.`
          : 'Insufficient wallet balance for this withdrawal.'
      );
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('pending withdrawals') ||
        err.message.includes('Insufficient wallet balance'))
    ) {
      throw err;
    }
  }

  const id = `wdreq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: Record<string, unknown> = {
    id,
    userId: params.userId,
    username: (params.username || 'player').trim().slice(0, 32) || 'player',
    amount: cleanAmount,
    upiId: cleanUpi,
    status: 'pending',
    createdAt: serverTimestamp(),
  };

  const cleanAccountName = (params.accountName || '').trim().slice(0, 80);
  if (cleanAccountName) {
    payload.accountName = cleanAccountName;
  }

  try {
    await setDoc(doc(db, 'walletWithdrawalRequests', id), payload);
    return id;
  } catch (err) {
    if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
      throw new Error('Could not submit withdrawal. Please verify your email address first.');
    }
    handleFirestoreError(err, OperationType.CREATE, `walletWithdrawalRequests/${id}`);
  }
}

export async function listUserWithdrawalRequests(uid: string): Promise<WalletWithdrawalRequest[]> {
  try {
    const q = query(
      collection(db, 'walletWithdrawalRequests'),
      where('userId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as WalletWithdrawalRequest)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletWithdrawalRequests');
  }
}

export async function superAdminListWithdrawalRequests(
  maxCount = 80
): Promise<WalletWithdrawalRequest[]> {
  try {
    const q = query(
      collection(db, 'walletWithdrawalRequests'),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WalletWithdrawalRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletWithdrawalRequests');
  }
}

export async function superAdminReviewWithdrawalRequest(params: {
  request: WalletWithdrawalRequest;
  decision: 'approved' | 'rejected';
  superAdminUid: string;
  payoutUtr?: string;
  rejectionReason?: string;
}): Promise<number | null> {
  const reqRef = doc(db, 'walletWithdrawalRequests', params.request.id);
  const walletRef = doc(db, 'virtualWallets', params.request.userId);
  const txId = `wdr_${params.request.id}`;
  const txRef = doc(db, 'walletTransactions', txId);

  let updatedBalance: number | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Withdrawal request not found.');
      }
      const reqData = reqSnap.data() as WalletWithdrawalRequest;
      if (reqData.status !== 'pending') {
        throw new Error('This withdrawal request has already been processed.');
      }

      if (params.decision === 'approved') {
        const wSnap = await tx.get(walletRef);
        if (!wSnap.exists()) {
          throw new Error('Player wallet not found.');
        }
        const current = wSnap.data() as VirtualWallet;
        if (current.availablePoints < reqData.amount) {
          throw new Error('Insufficient player wallet balance to complete this withdrawal.');
        }

        const nextAvailable = current.availablePoints - reqData.amount;
        const nextSpent = current.spentPoints + reqData.amount;

        tx.set(walletRef, {
          userId: reqData.userId,
          availablePoints: nextAvailable,
          earnedPoints: current.earnedPoints,
          spentPoints: nextSpent,
          lastTransactionId: txId,
          updatedAt: serverTimestamp(),
        });

        const cleanUtr = (params.payoutUtr || '').trim().slice(0, 64);
        tx.set(txRef, {
          id: txId,
          userId: reqData.userId,
          type: 'withdrawal',
          amount: -reqData.amount,
          balanceAfter: nextAvailable,
          description: `UPI Withdrawal to ${reqData.upiId}${cleanUtr ? ` (UTR: ${cleanUtr})` : ''}`.slice(0, 240),
          referenceId: (cleanUtr || reqData.upiId).slice(0, 128),
          createdBy: params.superAdminUid,
          createdAt: serverTimestamp(),
        });

        const updatePayload: Record<string, unknown> = {
          status: 'approved',
          reviewedBy: params.superAdminUid,
          reviewedAt: serverTimestamp(),
        };
        if (cleanUtr) {
          updatePayload.payoutUtr = cleanUtr;
        }
        tx.update(reqRef, updatePayload);

        updatedBalance = nextAvailable;
      } else {
        const cleanReason =
          (params.rejectionReason || '').trim().slice(0, 300) ||
          'Withdrawal request declined by admin.';
        tx.update(reqRef, {
          status: 'rejected',
          rejectionReason: cleanReason,
          reviewedBy: params.superAdminUid,
          reviewedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `walletWithdrawalRequests/${params.request.id}`);
  }

  try {
    await adminSendNotification({
      userId: params.request.userId,
      type: 'wallet_topup',
      title:
        params.decision === 'approved'
          ? `Withdrawal Paid: ${formatRupees(params.request.amount)}`
          : 'Withdrawal Declined',
      message:
        params.decision === 'approved'
          ? `${formatRupees(params.request.amount)} has been sent to ${params.request.upiId}.`
          : `Your withdrawal request of ${formatRupees(params.request.amount)} was declined. ${params.rejectionReason || ''}`.trim(),
      link: '/wallet',
    });
  } catch {
    // Do not fail completed transaction if notification write fails
  }

  return updatedBalance;
}

export async function getUserWallet(uid: string): Promise<VirtualWallet | null> {
  try {
    const snap = await getDoc(doc(db, 'virtualWallets', uid));
    return snap.exists() ? (snap.data() as VirtualWallet) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `virtualWallets/${uid}`);
  }
}

export async function adminListAllWallets(maxCount = 100): Promise<VirtualWallet[]> {
  try {
    const q = query(collection(db, 'virtualWallets'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VirtualWallet);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'virtualWallets');
  }
}

export async function listWalletTransactions(uid: string): Promise<WalletTransaction[]> {
  try {
    const q = query(
      collection(db, 'walletTransactions'),
      where('userId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as WalletTransaction)
      .sort((a, b) => {
        const at = a.createdAt?.toMillis?.() || 0;
        const bt = b.createdAt?.toMillis?.() || 0;
        return bt - at;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletTransactions');
  }
}

export async function listAllWalletTransactions(maxCount = 80): Promise<WalletTransaction[]> {
  try {
    const q = query(
      collection(db, 'walletTransactions'),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WalletTransaction);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletTransactions');
  }
}

export function isSuspiciousTransaction(tx: WalletTransaction): boolean {
  if (tx.flagged || tx.reviewStatus === 'flagged') return true;
  if (Math.abs(tx.amount) >= 2000 && tx.reviewStatus !== 'reviewed' && tx.reviewStatus !== 'clear') {
    return true;
  }
  return false;
}

export async function adminReviewWalletTransaction(params: {
  transactionId: string;
  adminUid: string;
  flagged: boolean;
  reviewStatus: 'clear' | 'flagged' | 'reviewed';
  flagReason?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'walletTransactions', params.transactionId), {
      flagged: params.flagged,
      reviewStatus: params.reviewStatus,
      flagReason: (params.flagReason || '').trim().slice(0, 300),
      reviewedBy: params.adminUid,
      reviewedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `walletTransactions/${params.transactionId}`);
  }
}

export async function adminAdjustVirtualPoints(params: {
  targetUid: string;
  adminUid: string;
  amount: number;
  type: 'reward' | 'tournament_activity' | 'tournament_entry' | 'admin_adjustment' | 'deposit';
  description: string;
  referenceId?: string;
  tournamentId?: string;
}): Promise<number> {
  const cleanAmount = Math.trunc(params.amount);
  if (cleanAmount === 0) {
    throw new Error('Amount cannot be zero.');
  }
  if (!params.description.trim()) {
    throw new Error('A recorded reason is required for wallet adjustments.');
  }

  const walletRef = doc(db, 'virtualWallets', params.targetUid);
  const txId = `wtx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const txRef = doc(db, 'walletTransactions', txId);

  try {
    const newBalance = await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(walletRef);
      const current: VirtualWallet = wSnap.exists()
        ? (wSnap.data() as VirtualWallet)
        : {
            userId: params.targetUid,
            availablePoints: 0,
            earnedPoints: 0,
            spentPoints: 0,
            updatedAt: serverTimestamp() as never,
          };

      const nextAvailable = current.availablePoints + cleanAmount;
      if (nextAvailable < 0) {
        throw new Error('Insufficient wallet balance for deduction.');
      }

      const nextEarned = cleanAmount > 0 ? current.earnedPoints + cleanAmount : current.earnedPoints;
      const nextSpent = cleanAmount < 0 ? current.spentPoints + Math.abs(cleanAmount) : current.spentPoints;

      tx.set(walletRef, {
        userId: params.targetUid,
        availablePoints: nextAvailable,
        earnedPoints: nextEarned,
        spentPoints: nextSpent,
        lastTransactionId: txId,
        updatedAt: serverTimestamp(),
      });

      const txPayload: Record<string, unknown> = {
        id: txId,
        userId: params.targetUid,
        type: params.type,
        amount: cleanAmount,
        balanceAfter: nextAvailable,
        description: params.description.trim().slice(0, 240),
        referenceId: (params.referenceId || '').slice(0, 128),
        createdBy: params.adminUid,
        createdAt: serverTimestamp(),
      };
      if (params.tournamentId) {
        txPayload.tournamentId = params.tournamentId;
      }

      tx.set(txRef, txPayload);

      return nextAvailable;
    });

    return newBalance;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `virtualWallets/${params.targetUid}`);
  }
}
