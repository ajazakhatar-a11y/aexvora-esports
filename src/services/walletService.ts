import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase/config';
import { VirtualWallet, WalletTransaction } from '../types';

export async function getUserWallet(uid: string): Promise<VirtualWallet | null> {
  try {
    const snap = await getDoc(doc(db, 'virtualWallets', uid));
    return snap.exists() ? (snap.data() as VirtualWallet) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `virtualWallets/${uid}`);
  }
}

export async function listWalletTransactions(uid: string): Promise<WalletTransaction[]> {
  try {
    const q = query(
      collection(db, 'walletTransactions'),
      where('userId', '==', uid),
      limit(50)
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

export async function listAllWalletTransactions(maxCount = 50): Promise<WalletTransaction[]> {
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

export async function adminAdjustVirtualPoints(params: {
  targetUid: string;
  adminUid: string;
  amount: number;
  type: 'reward' | 'tournament_activity' | 'admin_adjustment';
  description: string;
  referenceId?: string;
}): Promise<number> {
  const cleanAmount = Math.trunc(params.amount);
  if (cleanAmount === 0) {
    throw new Error('Point adjustment amount cannot be zero.');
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
        throw new Error('Insufficient virtual points balance for deduction.');
      }

      const nextEarned = cleanAmount > 0 ? current.earnedPoints + cleanAmount : current.earnedPoints;
      const nextSpent = cleanAmount < 0 ? current.spentPoints + Math.abs(cleanAmount) : current.spentPoints;

      tx.set(walletRef, {
        userId: params.targetUid,
        availablePoints: nextAvailable,
        earnedPoints: nextEarned,
        spentPoints: nextSpent,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        id: txId,
        userId: params.targetUid,
        type: params.type,
        amount: cleanAmount,
        balanceAfter: nextAvailable,
        description: params.description.trim().slice(0, 240),
        referenceId: (params.referenceId || '').slice(0, 128),
        createdBy: params.adminUid,
        createdAt: serverTimestamp(),
      });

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
