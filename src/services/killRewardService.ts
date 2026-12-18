import {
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
import { OperationType, auth, db, handleFirestoreError } from '../firebase/config';
import {
  KillRewardRequest,
  MatchResult,
  UserProfile,
  VirtualWallet,
} from '../types';
import { formatRupees } from '../utils/format';
import { writeAdminAuditLog } from './adminService';

export function calculateKillRewardAmount(kills: number, perKillRateInr: number): number {
  const safeKills = Number.isFinite(Number(kills))
    ? Math.max(0, Math.min(100, Math.floor(Number(kills))))
    : 0;
  const safeRate = Number.isFinite(Number(perKillRateInr))
    ? Math.max(0, Math.min(10000, Math.floor(Number(perKillRateInr))))
    : 0;
  return safeKills * safeRate;
}

export function buildKillRewardRequestId(matchId: string, participantId: string): string {
  return `kr_${matchId}_${participantId}`
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

export async function upsertKillRewardRequestFromResult(params: {
  result: MatchResult;
  perKillRateInr: number;
  matchNumber?: number;
  playerName?: string;
  gameUid?: string;
}): Promise<string | null> {
  const { result } = params;
  if (result.status !== 'verified' && result.status !== 'published') {
    return null;
  }

  const safeKills = Number.isFinite(Number(result.kills))
    ? Math.max(0, Math.min(100, Math.floor(Number(result.kills))))
    : 0;
  const safeRate = Number.isFinite(Number(params.perKillRateInr))
    ? Math.max(0, Math.min(10000, Math.floor(Number(params.perKillRateInr))))
    : 0;
  const rewardAmount = calculateKillRewardAmount(safeKills, safeRate);

  const reqId = buildKillRewardRequestId(result.matchId, result.participantId);
  const reqRef = doc(db, 'killRewardRequests', reqId);

  try {
    const existingSnap = await getDoc(reqRef);

    if (existingSnap.exists()) {
      const existing = existingSnap.data() as KillRewardRequest;
      // Never mutate or duplicate an already-paid kill reward request
      if (existing.status === 'paid') {
        return reqId;
      }
      if (rewardAmount <= 0) {
        await updateDoc(reqRef, {
          verifiedKills: safeKills,
          perKillRateInr: safeRate,
          rewardAmount: 0,
          status: 'rejected',
          adminNotes: 'Updated to 0 verified kills / ₹0 per-kill reward.',
          updatedAt: serverTimestamp(),
        });
        return reqId;
      }

      if (existing.status === 'pending' || existing.status === 'correction_requested') {
        await updateDoc(reqRef, {
          verifiedKills: safeKills,
          perKillRateInr: safeRate,
          rewardAmount,
          screenshotUrl: (result.screenshotUrl || existing.screenshotUrl || '').slice(0, 2048),
          updatedAt: serverTimestamp(),
        });
      }
      return reqId;
    }

    if (rewardAmount <= 0) {
      return null;
    }

    let resolvedPlayerName = (params.playerName || result.participantName || 'Player').trim();
    let resolvedGameUid = (params.gameUid || '').trim();

    if (!resolvedGameUid && result.submittedBy) {
      try {
        const userSnap = await getDoc(doc(db, 'users', result.submittedBy));
        if (userSnap.exists()) {
          const u = userSnap.data() as UserProfile;
          resolvedPlayerName = u.freeFireIgn || u.username || resolvedPlayerName;
          resolvedGameUid = u.freeFireUid || '';
        }
      } catch {
        // Non-fatal fallback to result participant details
      }
    }

    const payload: Record<string, unknown> = {
      id: reqId,
      tournamentId: result.tournamentId,
      tournamentName: result.tournamentName.slice(0, 120),
      matchId: result.matchId,
      participantId: result.participantId,
      participantName: result.participantName.slice(0, 80),
      userId: result.submittedBy,
      playerName: resolvedPlayerName.slice(0, 80) || result.participantName.slice(0, 80),
      verifiedKills: safeKills,
      perKillRateInr: safeRate,
      rewardAmount,
      currency: 'INR',
      resultId: result.id,
      status: 'pending',
      approvedBy: null,
      reviewedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (typeof params.matchNumber === 'number' && Number.isFinite(params.matchNumber)) {
      payload.matchNumber = Math.max(1, Math.min(100, Math.floor(params.matchNumber)));
    }
    if (resolvedGameUid) {
      payload.gameUid = resolvedGameUid.slice(0, 40);
    }
    if (result.screenshotUrl) {
      payload.screenshotUrl = result.screenshotUrl.slice(0, 2048);
    }

    await setDoc(reqRef, payload);
    return reqId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `killRewardRequests/${reqId}`);
  }
}

export async function listKillRewardRequests(maxCount = 120): Promise<KillRewardRequest[]> {
  try {
    const q = query(
      collection(db, 'killRewardRequests'),
      orderBy('createdAt', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as KillRewardRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'killRewardRequests');
  }
}

export function subscribeKillRewardRequests(
  onData: (items: KillRewardRequest[]) => void,
  maxCount = 120,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'killRewardRequests'),
    orderBy('createdAt', 'desc'),
    limit(maxCount)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as KillRewardRequest));
    },
    (err) => {
      if (auth.currentUser) {
        console.warn('Kill reward requests subscription error:', err);
      }
      onError?.(err);
    }
  );
}

export function subscribeUserKillRewardRequests(
  uid: string,
  onData: (items: KillRewardRequest[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'killRewardRequests'),
    where('userId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as KillRewardRequest)
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(list);
    },
    (err) => {
      if (auth.currentUser) {
        console.warn('User kill rewards subscription error:', err);
      }
      onError?.(err);
    }
  );
}

export async function adminReviewKillRewardRequest(params: {
  request: KillRewardRequest;
  decision: 'approve' | 'reject' | 'request_correction';
  adminUid: string;
  adminEmail?: string;
  adminRole?: 'admin' | 'super_admin';
  adminNotes?: string;
}): Promise<number | null> {
  const { request: targetReq, decision, adminUid } = params;
  const cleanNotes = (params.adminNotes || '').trim().slice(0, 500);

  if (decision === 'approve' && adminUid === targetReq.userId) {
    throw new Error(
      'Self-approval blocked: another administrator must verify and approve your own kill reward.'
    );
  }
  if (
    (decision === 'reject' || decision === 'request_correction') &&
    cleanNotes.length < 3
  ) {
    throw new Error('Please enter a short admin note (at least 3 characters) explaining why.');
  }

  const reqRef = doc(db, 'killRewardRequests', targetReq.id);
  const walletRef = doc(db, 'virtualWallets', targetReq.userId);
  const payTxId = `kr_pay_${targetReq.id}`.slice(0, 128);
  const payTxRef = doc(db, 'walletTransactions', payTxId);

  let updatedBalance: number | null = null;
  let previousStatus: string = targetReq.status;
  let nextStatus: KillRewardRequest['status'] = targetReq.status;

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Kill reward request not found.');
      }
      const reqData = reqSnap.data() as KillRewardRequest;
      previousStatus = reqData.status;

      if (reqData.status === 'paid') {
        throw new Error('This kill reward has already been paid. Double payout blocked.');
      }

      if (decision === 'approve') {
        if (adminUid === reqData.userId) {
          throw new Error(
            'Self-approval blocked: another administrator must verify and approve this kill reward.'
          );
        }
        if (reqData.status !== 'pending' && reqData.status !== 'correction_requested') {
          throw new Error(`Cannot approve a kill reward with status "${reqData.status}".`);
        }

        const expectedReward = calculateKillRewardAmount(
          reqData.verifiedKills,
          reqData.perKillRateInr
        );
        if (expectedReward <= 0 || expectedReward !== reqData.rewardAmount) {
          throw new Error(
            `Reward integrity mismatch (expected ₹${expectedReward}, recorded ₹${reqData.rewardAmount}).`
          );
        }

        const [wSnap, existingTxSnap] = await Promise.all([tx.get(walletRef), tx.get(payTxRef)]);
        if (existingTxSnap.exists()) {
          throw new Error('Kill reward wallet credit already exists (idempotency guard).');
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

        const nextAvailable = current.availablePoints + expectedReward;
        const nextEarned = current.earnedPoints + expectedReward;

        tx.set(walletRef, {
          userId: reqData.userId,
          availablePoints: nextAvailable,
          reservedPoints: current.reservedPoints || 0,
          earnedPoints: nextEarned,
          spentPoints: current.spentPoints,
          lastTransactionId: payTxId,
          updatedAt: serverTimestamp(),
        });

        tx.set(payTxRef, {
          id: payTxId,
          userId: reqData.userId,
          type: 'reward',
          amount: expectedReward,
          balanceAfter: nextAvailable,
          currency: 'INR',
          direction: 'credit',
          previousBalance: current.availablePoints,
          updatedBalance: nextAvailable,
          paymentReference: reqData.id.slice(0, 128),
          status: 'completed',
          idempotencyKey: payTxId,
          description: `Kill Reward (${reqData.verifiedKills} kills × ₹${reqData.perKillRateInr}) · ${reqData.tournamentName}`.slice(
            0,
            240
          ),
          referenceId: reqData.id.slice(0, 128),
          tournamentId: reqData.tournamentId,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
        });

        nextStatus = 'paid';
        tx.update(reqRef, {
          status: 'paid',
          approvedBy: adminUid,
          approvedAt: serverTimestamp(),
          reviewedBy: adminUid,
          reviewedAt: serverTimestamp(),
          ledgerTransactionId: payTxId,
          adminNotes: cleanNotes || 'Kills & screenshot verified — reward credited.',
          updatedAt: serverTimestamp(),
        });

        updatedBalance = nextAvailable;
      } else {
        nextStatus = decision === 'reject' ? 'rejected' : 'correction_requested';
        tx.update(reqRef, {
          status: nextStatus,
          reviewedBy: adminUid,
          reviewedAt: serverTimestamp(),
          adminNotes: cleanNotes,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `killRewardRequests/${targetReq.id}`);
  }

  // Deterministic deduplicated notification
  try {
    const notifId = `ntf_kr_${decision}_${targetReq.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: targetReq.userId,
      type: 'kill_reward',
      title:
        decision === 'approve'
          ? `Kill Reward Credited: ${formatRupees(targetReq.rewardAmount)}`
          : decision === 'reject'
            ? 'Kill Reward Request Rejected'
            : 'Kill Reward Correction Requested',
      message:
        decision === 'approve'
          ? `${targetReq.verifiedKills} verified kills in ${targetReq.tournamentName} earned you ${formatRupees(targetReq.rewardAmount)}.`
          : `Kill reward review for ${targetReq.tournamentName}: ${cleanNotes}`,
      link: '/wallet',
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }

  if (params.adminEmail) {
    await writeAdminAuditLog({
      actorId: adminUid,
      actorEmail: params.adminEmail,
      actorRole: params.adminRole || 'admin',
      action:
        decision === 'approve'
          ? 'kill_reward_approved'
          : decision === 'reject'
            ? 'kill_reward_rejected'
            : 'kill_reward_correction_requested',
      targetType: 'killRewardRequest',
      targetId: targetReq.id,
      previousState: previousStatus,
      newState: nextStatus,
      details: `${targetReq.playerName} (${targetReq.verifiedKills} kills × ₹${targetReq.perKillRateInr} = ₹${targetReq.rewardAmount})${cleanNotes ? ` · ${cleanNotes}` : ''}`,
    }).catch(() => {});
  }

  return updatedBalance;
}
