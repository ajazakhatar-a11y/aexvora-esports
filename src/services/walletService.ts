import {
  DocumentData,
  QueryDocumentSnapshot,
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
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { OperationType, auth, db, handleFirestoreError, storage } from '../firebase/config';
import {
  PaymentMethod,
  PaymentProviderMode,
  PaymentSettings,
  StatusHistoryEntry,
  VirtualWallet,
  WalletTopupRequest,
  WalletTransaction,
  WalletTransactionType,
  WalletWithdrawalRequest,
  WithdrawalStatus,
} from '../types';
import { formatRupees } from '../utils/format';
import { WalletReconciliationReport, runWalletReconciliationAudit } from '../utils/walletAudit';
import { adminSendNotification } from './notificationService';
import {
  isCreditedTopupStatus,
  isPendingTopupStatus,
  isValidUpiId,
  validatePaymentReference,
} from './paymentGatewayService';

export const DEFAULT_PHONEPE_QR_URL =
  '/assets/aistudio/MY_QR_PAGE_AccountQRCodeIndian_Bank_-_5575_DARK_THEME_f231c55d.png';
export const DEFAULT_PHONEPE_MERCHANT = 'Mrs Nurasa Khatoon';
export const DEFAULT_PHONEPE_NOTE =
  'Select an amount and pay directly via Google Pay, PhonePe, Paytm, BHIM, or any UPI app.';
export const DEFAULT_BANK_ACCOUNT_HINT = 'Indian Bank (...5575)';

export function buildDefaultPhonePeConfig(): PaymentSettings {
  return {
    id: 'phonepe',
    qrImageUrl: DEFAULT_PHONEPE_QR_URL,
    merchantName: DEFAULT_PHONEPE_MERCHANT,
    note: DEFAULT_PHONEPE_NOTE,
    bankAccountHint: DEFAULT_BANK_ACCOUNT_HINT,
    verificationMode: 'manual_upi',
    gatewayActive: false,
    upiIntentEnabled: true,
    qrFallbackEnabled: false,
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
    /^\/assets\/[a-zA-Z0-9_./-]+$/.test(trimmed) ||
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
  onError?: (err: unknown) => void,
  maxCount = 120
): () => void {
  const q = query(
    collection(db, 'walletTransactions'),
    where('userId', '==', uid),
    limit(maxCount)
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
    limit(50)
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
    limit(50)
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
  maxCount = 120,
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
  maxCount = 120,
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
  bankAccountHint?: string;
  verificationMode?: PaymentProviderMode;
  minAmount?: number;
  maxAmount?: number;
  feeFlat?: number;
  feePercent?: number;
  upiIntentEnabled?: boolean;
  qrFallbackEnabled?: boolean;
  enabled: boolean;
}): Promise<void> {
  const rawUrl = (params.qrImageUrl || '').trim();
  const cleanUrl = isSafeImageUrl(rawUrl) ? rawUrl : DEFAULT_PHONEPE_QR_URL;
  const cleanName = params.merchantName.trim().slice(0, 80);
  const cleanUpi = (params.upiId || '').trim().slice(0, 100);
  const cleanNote = (params.note || '').trim().slice(0, 300);
  const cleanHint = (params.bankAccountHint || '').trim().slice(0, 80);
  const minAmount = Math.max(1, Math.min(50000, Math.trunc(params.minAmount ?? 10)));
  const maxAmount = Math.max(minAmount, Math.min(50000, Math.trunc(params.maxAmount ?? 50000)));
  const feeFlat = Math.max(0, Math.min(500, Math.trunc(params.feeFlat ?? 0)));
  const feePercentRaw = Number(params.feePercent ?? 0);
  const feePercent = Number.isFinite(feePercentRaw)
    ? Math.max(0, Math.min(10, Math.round(feePercentRaw * 100) / 100))
    : 0;

  if (cleanName.length < 2) {
    throw new Error('Merchant / receiver name must be at least 2 characters.');
  }
  if (cleanUpi && !isValidUpiId(cleanUpi)) {
    throw new Error('Receiver UPI ID format is invalid (e.g. name@ybl or merchant@okaxis).');
  }

  const payload: Record<string, unknown> = {
    id: 'phonepe',
    qrImageUrl: cleanUrl,
    merchantName: cleanName,
    enabled: Boolean(params.enabled),
    verificationMode: params.verificationMode || 'manual_upi',
    gatewayActive: false,
    minAmount,
    maxAmount,
    feeFlat,
    feePercent,
    upiIntentEnabled: params.upiIntentEnabled !== false,
    qrFallbackEnabled: false,
    updatedBy: params.superAdminUid,
    updatedAt: serverTimestamp(),
  };
  if (cleanUpi) payload.upiId = cleanUpi;
  if (cleanNote) payload.note = cleanNote;
  if (cleanHint) payload.bankAccountHint = cleanHint;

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
      bankAccountHint: DEFAULT_BANK_ACCOUNT_HINT,
      verificationMode: 'manual_upi',
      gatewayActive: false,
      minAmount: 10,
      maxAmount: 50000,
      feeFlat: 0,
      feePercent: 0,
      upiIntentEnabled: true,
      qrFallbackEnabled: false,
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
  paymentMethod?: PaymentMethod;
  screenshotFile?: File | null;
}): Promise<string> {
  const cleanAmount = Math.trunc(Number(params.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 1 || cleanAmount > 50000) {
    throw new Error('Amount must be between ₹1 and ₹50,000.');
  }

  const refCheck = validatePaymentReference(params.utrNumber);
  if (!refCheck.valid) {
    throw new Error(refCheck.hint || 'Enter a valid UTR / Transaction ID (6-64 letters or numbers).');
  }
  const cleanUtr = refCheck.clean;

  const requestId = `utr_${cleanUtr.toLowerCase()}`;
  const reqRef = doc(db, 'walletTopupRequests', requestId);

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

  const initialHistory: StatusHistoryEntry[] = [
    {
      actorId: params.userId,
      actorRole: 'player',
      previousStatus: 'none',
      newStatus: 'pending',
      reason: `Submitted ${params.paymentMethod || 'upi_qr'} reference ${cleanUtr} for ₹${cleanAmount}`,
      timestamp: new Date().toISOString(),
    },
  ];

  const payload: Record<string, unknown> = {
    id: requestId,
    userId: params.userId,
    username: (params.username || 'player').trim().slice(0, 32) || 'player',
    amount: cleanAmount,
    currency: 'INR',
    utrNumber: cleanUtr,
    paymentMethod: params.paymentMethod || 'upi_qr',
    verificationSource: 'manual_bank_check',
    gatewayProvider: 'manual_upi',
    statusHistory: initialHistory,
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
      throw new Error(
        'Could not submit request. Verify your email or ensure this UTR was not already used.'
      );
    }
    handleFirestoreError(err, OperationType.CREATE, `walletTopupRequests/${requestId}`);
  }
}

export async function listUserTopupRequests(uid: string): Promise<WalletTopupRequest[]> {
  try {
    const q = query(
      collection(db, 'walletTopupRequests'),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as WalletTopupRequest)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletTopupRequests');
  }
}

export async function superAdminListTopupRequests(maxCount = 120): Promise<WalletTopupRequest[]> {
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
      if (!isPendingTopupStatus(reqData.status)) {
        throw new Error('This request has already been processed.');
      }

      const existingHistory = Array.isArray(reqData.statusHistory) ? reqData.statusHistory : [];

      if (params.decision === 'approved') {
        const [wSnap, existingTxSnap] = await Promise.all([tx.get(walletRef), tx.get(txRef)]);
        if (existingTxSnap.exists()) {
          throw new Error('Duplicate wallet credit detected for this UTR. Aborted safely.');
        }

        const current: VirtualWallet = wSnap.exists()
          ? (wSnap.data() as VirtualWallet)
          : {
              userId: reqData.userId,
              availablePoints: 0,
              reservedPoints: 0,
              earnedPoints: 0,
              spentPoints: 0,
              updatedAt: serverTimestamp() as never,
            };

        const prevAvailable = current.availablePoints;
        const nextAvailable = prevAvailable + reqData.amount;
        const nextEarned = current.earnedPoints + reqData.amount;

        tx.set(walletRef, {
          userId: reqData.userId,
          availablePoints: nextAvailable,
          reservedPoints: current.reservedPoints || 0,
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
          currency: 'INR',
          direction: 'credit',
          previousBalance: prevAvailable,
          updatedBalance: nextAvailable,
          paymentReference: reqData.utrNumber.slice(0, 128),
          status: 'completed',
          idempotencyKey: txId,
          description: `UPI Wallet Deposit (UTR: ${reqData.utrNumber})`.slice(0, 240),
          referenceId: reqData.utrNumber.slice(0, 128),
          createdBy: params.superAdminUid,
          createdAt: serverTimestamp(),
        });

        const nextHistory: StatusHistoryEntry[] = [
          ...existingHistory,
          {
            actorId: params.superAdminUid,
            actorRole: 'super_admin' as const,
            previousStatus: reqData.status,
            newStatus: 'approved' as const,
            reason: `Bank statement verified for UTR ${reqData.utrNumber}`,
            timestamp: new Date().toISOString(),
          },
        ].slice(-20);

        tx.update(reqRef, {
          status: 'approved',
          verifiedAmount: reqData.amount,
          verificationSource: reqData.verificationSource || 'manual_bank_check',
          statusHistory: nextHistory,
          reviewedBy: params.superAdminUid,
          reviewedAt: serverTimestamp(),
        });

        updatedBalance = nextAvailable;
      } else {
        const cleanReason =
          (params.rejectionReason || '').trim().slice(0, 300) ||
          'Payment could not be verified in the linked bank statement.';

        const nextHistory: StatusHistoryEntry[] = [
          ...existingHistory,
          {
            actorId: params.superAdminUid,
            actorRole: 'super_admin' as const,
            previousStatus: reqData.status,
            newStatus: 'rejected' as const,
            reason: cleanReason,
            timestamp: new Date().toISOString(),
          },
        ].slice(-20);

        tx.update(reqRef, {
          status: 'rejected',
          rejectionReason: cleanReason,
          statusHistory: nextHistory,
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
          ? `Your UPI payment (UTR: ${params.request.utrNumber}) was verified and ${formatRupees(params.request.amount)} was added to your wallet.`
          : `Your deposit request for ${formatRupees(params.request.amount)} (UTR: ${params.request.utrNumber}) was rejected. ${params.rejectionReason || ''}`.trim(),
      link: '/wallet',
    });
  } catch {
    // Non-fatal
  }

  return updatedBalance;
}

/**
 * Reverses an erroneously approved top-up request safely inside an atomic Firestore transaction.
 * Rejects reversal cleanly if player balance is insufficient rather than creating a negative balance.
 */
export async function superAdminReverseTopupRequest(params: {
  request: WalletTopupRequest;
  superAdminUid: string;
  reason: string;
}): Promise<number> {
  const cleanReason = params.reason.trim().slice(0, 300);
  if (cleanReason.length < 5) {
    throw new Error('Provide a clear reversal reason (at least 5 characters).');
  }

  const reqRef = doc(db, 'walletTopupRequests', params.request.id);
  const walletRef = doc(db, 'virtualWallets', params.request.userId);
  const revTxId = `rev_${params.request.id}`.slice(0, 128);
  const revTxRef = doc(db, 'walletTransactions', revTxId);

  let updatedBalance = 0;

  try {
    await runTransaction(db, async (tx) => {
      const [reqSnap, wSnap, existingRevSnap] = await Promise.all([
        tx.get(reqRef),
        tx.get(walletRef),
        tx.get(revTxRef),
      ]);

      if (!reqSnap.exists()) {
        throw new Error('Top-up request not found.');
      }
      const reqData = reqSnap.data() as WalletTopupRequest;
      if (!isCreditedTopupStatus(reqData.status)) {
        throw new Error('Only credited deposits can be reversed.');
      }
      if (existingRevSnap.exists()) {
        throw new Error('A reversal ledger entry already exists for this request.');
      }
      if (!wSnap.exists()) {
        throw new Error('Player wallet not found.');
      }

      const current = wSnap.data() as VirtualWallet;
      if (current.availablePoints < reqData.amount) {
        throw new Error(
          `Cannot auto-reverse ${formatRupees(reqData.amount)}: player only has ${formatRupees(current.availablePoints)} available (${formatRupees(reqData.amount - current.availablePoints)} already spent).`
        );
      }

      const nextAvailable = current.availablePoints - reqData.amount;
      const nextEarned = Math.max(0, current.earnedPoints - reqData.amount);

      tx.set(walletRef, {
        userId: reqData.userId,
        availablePoints: nextAvailable,
        reservedPoints: current.reservedPoints || 0,
        earnedPoints: nextEarned,
        spentPoints: current.spentPoints,
        lastTransactionId: revTxId,
        updatedAt: serverTimestamp(),
      });

      tx.set(revTxRef, {
        id: revTxId,
        userId: reqData.userId,
        type: 'reversal',
        amount: -reqData.amount,
        balanceAfter: nextAvailable,
        currency: 'INR',
        direction: 'debit',
        previousBalance: current.availablePoints,
        updatedBalance: nextAvailable,
        paymentReference: reqData.utrNumber.slice(0, 128),
        status: 'completed',
        idempotencyKey: revTxId,
        description: `Deposit Reversal (UTR: ${reqData.utrNumber}) · ${cleanReason}`.slice(0, 240),
        referenceId: reqData.id.slice(0, 128),
        createdBy: params.superAdminUid,
        createdAt: serverTimestamp(),
      });

      const existingHistory = Array.isArray(reqData.statusHistory) ? reqData.statusHistory : [];
      const nextHistory: StatusHistoryEntry[] = [
        ...existingHistory,
        {
          actorId: params.superAdminUid,
          actorRole: 'super_admin' as const,
          previousStatus: reqData.status,
          newStatus: 'reversed' as const,
          reason: cleanReason,
          timestamp: new Date().toISOString(),
        },
      ].slice(-20);

      tx.update(reqRef, {
        status: 'reversed',
        rejectionReason: cleanReason,
        statusHistory: nextHistory,
        reversedBy: params.superAdminUid,
        reversedAt: serverTimestamp(),
      });

      updatedBalance = nextAvailable;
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
      title: `Deposit Reversed: ${formatRupees(params.request.amount)}`,
      message: `Deposit (UTR: ${params.request.utrNumber}) was reversed. Reason: ${cleanReason}`,
      link: '/wallet',
    });
  } catch {
    // Non-fatal
  }

  return updatedBalance;
}

export function maskUpiId(upi: string): string {
  const clean = upi.trim();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = clean.slice(0, atIndex);
  const handle = clean.slice(atIndex);
  if (local.length <= 2) {
    return `${local[0] || '*'}***${handle}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-1)}${handle}`;
}

export function isActiveWithdrawalStatus(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'REQUESTED' || s === 'PROCESSING' || s === 'PENDING';
}

export function isPaidWithdrawalStatus(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'PAID' || s === 'APPROVED' || s === 'SUCCESS';
}

export function isReleasedWithdrawalStatus(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'FAILED' || s === 'REJECTED' || s === 'REVERSED' || s === 'CANCELLED';
}

export async function submitWithdrawalRequest(params: {
  userId: string;
  username: string;
  amount: number;
  upiId: string;
  accountName?: string;
  availableBalance?: number;
}): Promise<string> {
  const cleanAmount = Math.trunc(Number(params.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 10 || cleanAmount > 50000) {
    throw new Error('Withdrawal amount must be between ₹10 and ₹50,000.');
  }

  const cleanUpi = params.upiId.trim();
  if (!isValidUpiId(cleanUpi)) {
    throw new Error('Enter a valid UPI ID without spaces (e.g. name@ybl).');
  }

  const id = `wdreq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const reqRef = doc(db, 'walletWithdrawalRequests', id);
  const walletRef = doc(db, 'virtualWallets', params.userId);
  const holdTxId = `wdr_res_${id}`.slice(0, 128);
  const holdTxRef = doc(db, 'walletTransactions', holdTxId);
  const cleanAccountName = (params.accountName || '').trim().slice(0, 80);
  const maskedUpi = maskUpiId(cleanUpi);

  try {
    await runTransaction(db, async (tx) => {
      const [wSnap, existingHoldSnap] = await Promise.all([
        tx.get(walletRef),
        tx.get(holdTxRef),
      ]);

      if (existingHoldSnap.exists()) {
        throw new Error('Duplicate withdrawal reservation detected. Please retry.');
      }
      if (!wSnap.exists()) {
        throw new Error('Insufficient wallet balance for this withdrawal.');
      }

      const current = wSnap.data() as VirtualWallet;
      if (current.availablePoints < cleanAmount) {
        throw new Error(
          `Insufficient available balance (₹${current.availablePoints} available, ₹${cleanAmount} requested).`
        );
      }

      const nextAvailable = current.availablePoints - cleanAmount;
      const nextReserved = (current.reservedPoints || 0) + cleanAmount;

      tx.update(walletRef, {
        availablePoints: nextAvailable,
        reservedPoints: nextReserved,
        lastTransactionId: holdTxId,
        updatedAt: serverTimestamp(),
      });

      tx.set(holdTxRef, {
        id: holdTxId,
        userId: params.userId,
        type: 'withdrawal',
        amount: -cleanAmount,
        balanceAfter: nextAvailable,
        currency: 'INR',
        direction: 'debit',
        previousBalance: current.availablePoints,
        updatedBalance: nextAvailable,
        paymentReference: maskedUpi.slice(0, 128),
        status: 'pending',
        idempotencyKey: holdTxId,
        description: `Withdrawal Hold (Pending Payout to ${maskedUpi})`.slice(0, 240),
        referenceId: id.slice(0, 128),
        createdBy: params.userId,
        createdAt: serverTimestamp(),
      });

      const reqPayload: Record<string, unknown> = {
        id,
        userId: params.userId,
        username: (params.username || 'player').trim().slice(0, 32) || 'player',
        amount: cleanAmount,
        currency: 'INR',
        upiId: cleanUpi,
        maskedUpiId: maskedUpi,
        payoutMethod: 'upi',
        fundsReserved: true,
        ledgerTransactionId: holdTxId,
        status: 'REQUESTED' as WithdrawalStatus,
        statusHistory: [
          {
            actorId: params.userId,
            actorRole: 'player',
            previousStatus: 'none',
            newStatus: 'REQUESTED',
            reason: `Reserved ₹${cleanAmount} for UPI payout to ${maskedUpi}`,
            timestamp: new Date().toISOString(),
          },
        ],
        createdAt: serverTimestamp(),
      };
      if (cleanAccountName) {
        reqPayload.accountName = cleanAccountName;
      }

      tx.set(reqRef, reqPayload);
    });

    return id;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `walletWithdrawalRequests/${id}`);
  }
}

export async function listUserWithdrawalRequests(uid: string): Promise<WalletWithdrawalRequest[]> {
  try {
    const q = query(
      collection(db, 'walletWithdrawalRequests'),
      where('userId', '==', uid),
      limit(50)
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
  maxCount = 120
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
  decision: 'processing' | 'approved' | 'paid' | 'rejected' | 'failed' | 'reversed';
  superAdminUid: string;
  payoutUtr?: string;
  providerReference?: string;
  rejectionReason?: string;
}): Promise<number | null> {
  const reqRef = doc(db, 'walletWithdrawalRequests', params.request.id);
  const walletRef = doc(db, 'virtualWallets', params.request.userId);
  const legacyTxId = `wdr_${params.request.id}`.slice(0, 128);
  const legacyTxRef = doc(db, 'walletTransactions', legacyTxId);
  const relTxId = `wdr_rel_${params.request.id}`.slice(0, 128);
  const relTxRef = doc(db, 'walletTransactions', relTxId);

  const normalizedDecision =
    params.decision === 'approved' ? 'paid' : params.decision;
  const cleanUtr = (params.payoutUtr || '').trim().slice(0, 64);
  const cleanProviderRef = (params.providerReference || '').trim().slice(0, 80);

  if (normalizedDecision === 'paid' && cleanUtr.length < 6) {
    throw new Error(
      'Enter the verified bank/UPI payout UTR or reference (at least 6 characters) before marking Paid.'
    );
  }

  let updatedBalance: number | null = null;
  const nextStatusForNotif: WithdrawalStatus =
    normalizedDecision === 'processing'
      ? 'PROCESSING'
      : normalizedDecision === 'paid'
        ? 'PAID'
        : normalizedDecision === 'failed'
          ? 'FAILED'
          : normalizedDecision === 'reversed'
            ? 'REVERSED'
            : 'REJECTED';

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Withdrawal request not found.');
      }
      const reqData = reqSnap.data() as WalletWithdrawalRequest;
      const existingHistory = Array.isArray(reqData.statusHistory) ? reqData.statusHistory : [];

      if (normalizedDecision === 'processing') {
        if (!isActiveWithdrawalStatus(reqData.status)) {
          throw new Error('Only pending or requested withdrawals can be moved to Processing.');
        }
        if (String(reqData.status).toUpperCase() === 'PROCESSING') {
          throw new Error('Withdrawal is already marked as Processing.');
        }

        const nextHistory: StatusHistoryEntry[] = [
          ...existingHistory,
          {
            actorId: params.superAdminUid,
            actorRole: 'super_admin' as const,
            previousStatus: reqData.status as WithdrawalStatus,
            newStatus: 'PROCESSING' as const,
            reason: cleanProviderRef
              ? `Payout initiated (Ref: ${cleanProviderRef})`
              : 'Manual UPI payout queued for settlement',
            timestamp: new Date().toISOString(),
          },
        ].slice(-20);

        tx.update(reqRef, {
          status: 'PROCESSING',
          ...(cleanProviderRef ? { providerReference: cleanProviderRef } : {}),
          statusHistory: nextHistory,
          reviewedBy: params.superAdminUid,
          reviewedAt: serverTimestamp(),
        });
        return;
      }

      if (normalizedDecision === 'paid') {
        if (!isActiveWithdrawalStatus(reqData.status)) {
          throw new Error('This withdrawal request cannot be marked Paid in its current state.');
        }

        const [wSnap, existingLegacySnap] = await Promise.all([
          tx.get(walletRef),
          tx.get(legacyTxRef),
        ]);
        if (!wSnap.exists()) {
          throw new Error('Player wallet not found.');
        }
        const current = wSnap.data() as VirtualWallet;

        if (reqData.fundsReserved) {
          // Funds were already deducted from availablePoints and held in reservedPoints at request time
          const nextReserved = Math.max(0, (current.reservedPoints || 0) - reqData.amount);
          const nextSpent = current.spentPoints + reqData.amount;

          tx.set(walletRef, {
            userId: reqData.userId,
            availablePoints: current.availablePoints,
            reservedPoints: nextReserved,
            earnedPoints: current.earnedPoints,
            spentPoints: nextSpent,
            lastTransactionId: reqData.ledgerTransactionId || `wdr_res_${reqData.id}`,
            updatedAt: serverTimestamp(),
          });

          updatedBalance = current.availablePoints;
        } else {
          // Legacy unreserved 'pending' withdrawal path
          if (existingLegacySnap.exists()) {
            throw new Error('Duplicate withdrawal payout transaction detected.');
          }
          if (current.availablePoints < reqData.amount) {
            throw new Error('Insufficient player wallet balance to complete this withdrawal.');
          }

          const nextAvailable = current.availablePoints - reqData.amount;
          const nextSpent = current.spentPoints + reqData.amount;

          tx.set(walletRef, {
            userId: reqData.userId,
            availablePoints: nextAvailable,
            reservedPoints: current.reservedPoints || 0,
            earnedPoints: current.earnedPoints,
            spentPoints: nextSpent,
            lastTransactionId: legacyTxId,
            updatedAt: serverTimestamp(),
          });

          tx.set(legacyTxRef, {
            id: legacyTxId,
            userId: reqData.userId,
            type: 'withdrawal',
            amount: -reqData.amount,
            balanceAfter: nextAvailable,
            currency: 'INR',
            direction: 'debit',
            previousBalance: current.availablePoints,
            updatedBalance: nextAvailable,
            paymentReference: cleanUtr.slice(0, 128),
            status: 'completed',
            idempotencyKey: legacyTxId,
            description: `UPI Withdrawal to ${reqData.maskedUpiId || reqData.upiId} (UTR: ${cleanUtr})`.slice(0, 240),
            referenceId: cleanUtr.slice(0, 128),
            createdBy: params.superAdminUid,
            createdAt: serverTimestamp(),
          });

          updatedBalance = nextAvailable;
        }

        const nextHistory: StatusHistoryEntry[] = [
          ...existingHistory,
          {
            actorId: params.superAdminUid,
            actorRole: 'super_admin' as const,
            previousStatus: reqData.status as WithdrawalStatus,
            newStatus: 'PAID' as const,
            reason: `Confirmed payout via UTR ${cleanUtr}`,
            timestamp: new Date().toISOString(),
          },
        ].slice(-20);

        tx.update(reqRef, {
          status: 'PAID',
          payoutUtr: cleanUtr,
          ledgerTransactionId: reqData.fundsReserved
            ? reqData.ledgerTransactionId || `wdr_res_${reqData.id}`
            : legacyTxId,
          statusHistory: nextHistory,
          reviewedBy: params.superAdminUid,
          reviewedAt: serverTimestamp(),
          settledAt: serverTimestamp(),
        });
        return;
      }

      // REJECTED / FAILED / REVERSED
      const targetFailureStatus: WithdrawalStatus =
        normalizedDecision === 'failed'
          ? 'FAILED'
          : normalizedDecision === 'reversed'
            ? 'REVERSED'
            : 'REJECTED';

      if (targetFailureStatus === 'REVERSED') {
        if (!isPaidWithdrawalStatus(reqData.status)) {
          throw new Error('Only settled PAID withdrawals can be marked Reversed.');
        }
      } else if (!isActiveWithdrawalStatus(reqData.status)) {
        throw new Error('This withdrawal request has already been finalized.');
      }

      const cleanReason =
        (params.rejectionReason || '').trim().slice(0, 300) ||
        (targetFailureStatus === 'FAILED'
          ? 'Bank/UPI payout failed during processing — reserved amount released.'
          : targetFailureStatus === 'REVERSED'
            ? 'Payout reversed by bank/UPI provider — funds restored to wallet.'
            : 'Withdrawal request declined by admin.');

      const [wSnap, existingRelSnap] = await Promise.all([
        tx.get(walletRef),
        tx.get(relTxRef),
      ]);

      if (reqData.fundsReserved || targetFailureStatus === 'REVERSED') {
        if (existingRelSnap.exists()) {
          throw new Error('Reserved funds for this withdrawal were already released.');
        }
        if (!wSnap.exists()) {
          throw new Error('Player wallet not found.');
        }
        const current = wSnap.data() as VirtualWallet;
        const nextAvailable = current.availablePoints + reqData.amount;
        const nextReserved =
          reqData.fundsReserved && !isPaidWithdrawalStatus(reqData.status)
            ? Math.max(0, (current.reservedPoints || 0) - reqData.amount)
            : current.reservedPoints || 0;
        const nextSpent = isPaidWithdrawalStatus(reqData.status)
          ? Math.max(0, current.spentPoints - reqData.amount)
          : current.spentPoints;

        tx.set(walletRef, {
          userId: reqData.userId,
          availablePoints: nextAvailable,
          reservedPoints: nextReserved,
          earnedPoints: current.earnedPoints,
          spentPoints: nextSpent,
          lastTransactionId: relTxId,
          updatedAt: serverTimestamp(),
        });

        tx.set(relTxRef, {
          id: relTxId,
          userId: reqData.userId,
          type: 'refund',
          amount: reqData.amount,
          balanceAfter: nextAvailable,
          currency: 'INR',
          direction: 'credit',
          previousBalance: current.availablePoints,
          updatedBalance: nextAvailable,
          paymentReference: reqData.id.slice(0, 128),
          status: 'completed',
          idempotencyKey: relTxId,
          description: `Withdrawal Refund (${targetFailureStatus}) · ${cleanReason}`.slice(0, 240),
          referenceId: reqData.id.slice(0, 128),
          createdBy: params.superAdminUid,
          createdAt: serverTimestamp(),
        });

        updatedBalance = nextAvailable;
      }

      const nextHistory: StatusHistoryEntry[] = [
        ...existingHistory,
        {
          actorId: params.superAdminUid,
          actorRole: 'super_admin' as const,
          previousStatus: reqData.status as WithdrawalStatus,
          newStatus: targetFailureStatus,
          reason: cleanReason,
          timestamp: new Date().toISOString(),
        },
      ].slice(-20);

      tx.update(reqRef, {
        status: targetFailureStatus,
        rejectionReason: cleanReason,
        statusHistory: nextHistory,
        reviewedBy: params.superAdminUid,
        reviewedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `walletWithdrawalRequests/${params.request.id}`);
  }

  try {
    const notifId = `ntf_wdr_${nextStatusForNotif}_${params.request.id}`
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 128);
    const title =
      nextStatusForNotif === 'PAID'
        ? `Withdrawal Paid: ${formatRupees(params.request.amount)}`
        : nextStatusForNotif === 'PROCESSING'
          ? `Withdrawal Processing: ${formatRupees(params.request.amount)}`
          : nextStatusForNotif === 'FAILED'
            ? 'Withdrawal Failed — Funds Restored'
            : nextStatusForNotif === 'REVERSED'
              ? 'Withdrawal Reversed — Funds Restored'
              : 'Withdrawal Declined — Funds Restored';
    const message =
      nextStatusForNotif === 'PAID'
        ? `${formatRupees(params.request.amount)} was sent to ${params.request.maskedUpiId || params.request.upiId} (UTR: ${cleanUtr}).`
        : nextStatusForNotif === 'PROCESSING'
          ? `Your withdrawal of ${formatRupees(params.request.amount)} is now being processed.`
          : `${formatRupees(params.request.amount)} was returned to your available wallet balance. ${params.rejectionReason || ''}`.trim();

    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: params.request.userId,
      type: 'wallet_withdrawal',
      title: title.slice(0, 120),
      message: message.slice(0, 500),
      link: '/wallet',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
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

export async function adminListAllWallets(maxCount = 200): Promise<VirtualWallet[]> {
  try {
    const q = query(collection(db, 'virtualWallets'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VirtualWallet);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'virtualWallets');
  }
}

export async function listWalletTransactions(uid: string, maxCount = 120): Promise<WalletTransaction[]> {
  try {
    const q = query(
      collection(db, 'walletTransactions'),
      where('userId', '==', uid),
      limit(maxCount)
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

export async function listAllWalletTransactions(maxCount = 150): Promise<WalletTransaction[]> {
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

export async function listWalletTransactionsPage(params: {
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}): Promise<{
  items: WalletTransaction[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const pageSize = Math.max(10, Math.min(200, params.pageSize || 50));
  try {
    const q = params.cursor
      ? query(
          collection(db, 'walletTransactions'),
          orderBy('createdAt', 'desc'),
          startAfter(params.cursor),
          limit(pageSize + 1)
        )
      : query(
          collection(db, 'walletTransactions'),
          orderBy('createdAt', 'desc'),
          limit(pageSize + 1)
        );
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map((d) => d.data() as WalletTransaction),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'walletTransactions');
  }
}

export async function runLiveWalletReconciliation(): Promise<WalletReconciliationReport> {
  const [wallets, transactions, topupRequests, withdrawalRequests] = await Promise.all([
    adminListAllWallets(500),
    listAllWalletTransactions(500),
    superAdminListTopupRequests(500),
    superAdminListWithdrawalRequests(500),
  ]);
  return runWalletReconciliationAudit({
    wallets,
    transactions,
    topupRequests,
    withdrawalRequests,
  });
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
  type: WalletTransactionType;
  description: string;
  referenceId?: string;
  tournamentId?: string;
  idempotencyKey?: string;
}): Promise<number> {
  const cleanAmount = Math.trunc(params.amount);
  if (cleanAmount === 0) {
    throw new Error('Amount cannot be zero.');
  }
  if (!params.description.trim()) {
    throw new Error('A recorded reason is required for wallet adjustments.');
  }

  const walletRef = doc(db, 'virtualWallets', params.targetUid);
  const safeIdemKey = params.idempotencyKey
    ? params.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128)
    : `wtx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const txId = safeIdemKey;
  const txRef = doc(db, 'walletTransactions', txId);

  try {
    const newBalance = await runTransaction(db, async (tx) => {
      const [wSnap, existingTxSnap] = await Promise.all([tx.get(walletRef), tx.get(txRef)]);

      if (existingTxSnap.exists()) {
        // Idempotent replay: return recorded post-balance without double-credit/double-debit
        return (existingTxSnap.data() as WalletTransaction).balanceAfter;
      }

      const current: VirtualWallet = wSnap.exists()
        ? (wSnap.data() as VirtualWallet)
        : {
            userId: params.targetUid,
            availablePoints: 0,
            reservedPoints: 0,
            earnedPoints: 0,
            spentPoints: 0,
            updatedAt: serverTimestamp() as never,
          };

      const nextAvailable = current.availablePoints + cleanAmount;
      if (nextAvailable < 0) {
        throw new Error('Insufficient wallet balance for deduction.');
      }

      const nextEarned = cleanAmount > 0 ? current.earnedPoints + cleanAmount : current.earnedPoints;
      const nextSpent =
        cleanAmount < 0 ? current.spentPoints + Math.abs(cleanAmount) : current.spentPoints;

      tx.set(walletRef, {
        userId: params.targetUid,
        availablePoints: nextAvailable,
        reservedPoints: current.reservedPoints || 0,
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
        currency: 'INR',
        direction: cleanAmount >= 0 ? 'credit' : 'debit',
        previousBalance: current.availablePoints,
        updatedBalance: nextAvailable,
        paymentReference: (params.referenceId || '').slice(0, 128),
        status: 'completed',
        idempotencyKey: txId,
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

