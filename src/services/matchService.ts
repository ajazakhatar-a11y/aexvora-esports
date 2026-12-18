import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { OperationType, db, handleFirestoreError, storage } from '../firebase/config';
import {
  Match,
  MatchResult,
  MatchRoomCredentials,
  MatchStatus,
  ResultStatus,
  ScoreAuditEntry,
  ScoringConfig,
  Tournament,
  UserProfile,
} from '../types';
import { upsertKillRewardRequestFromResult } from './killRewardService';

const PUBLIC_MATCH_STATUSES: MatchStatus[] = [
  'scheduled',
  'live',
  'completed',
  'cancelled',
];

export async function listMatches(maxCount = 50): Promise<Match[]> {
  try {
    const q = query(
      collection(db, 'matches'),
      where('status', 'in', PUBLIC_MATCH_STATUSES),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Match)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'matches');
  }
}

export async function listMatchesForTournament(tournamentId: string): Promise<Match[]> {
  try {
    const q = query(
      collection(db, 'matches'),
      where('status', 'in', PUBLIC_MATCH_STATUSES),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Match)
      .filter((m) => m.tournamentId === tournamentId)
      .sort((a, b) => a.matchNumber - b.matchNumber);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'matches');
  }
}

export async function createMatch(input: {
  tournamentId: string;
  tournamentName: string;
  matchNumber: number;
  roundName: string;
  map: string;
  scheduledDate: string;
  scheduledTime: string;
  roomReleaseAt?: string;
}): Promise<string> {
  const id = `mtc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const rawNum = Number(input.matchNumber);
  const safeMatchNumber = Number.isFinite(rawNum)
    ? Math.max(1, Math.min(100, Math.floor(rawNum)))
    : 1;
  try {
    await setDoc(doc(db, 'matches', id), {
      id,
      tournamentId: input.tournamentId,
      tournamentName: input.tournamentName.trim().slice(0, 120),
      matchNumber: safeMatchNumber,
      roundName: (input.roundName || 'Main Lobby').trim().slice(0, 60) || 'Main Lobby',
      map: (input.map || 'Bermuda').trim().slice(0, 40) || 'Bermuda',
      scheduledDate: (input.scheduledDate || '').trim().slice(0, 20),
      scheduledTime: (input.scheduledTime || '').trim().slice(0, 20),
      roomReleaseAt: (input.roomReleaseAt || '').trim().slice(0, 40),
      roomPublished: false,
      status: 'scheduled' as MatchStatus,
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `matches/${id}`);
  }
}

export async function updateMatchStatus(
  matchId: string,
  updates: Partial<Pick<Match, 'status' | 'roomPublished' | 'scheduledDate' | 'scheduledTime' | 'roomReleaseAt'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });

    if (updates.status === 'live' || updates.status === 'completed') {
      const mSnap = await getDoc(doc(db, 'matches', matchId));
      if (mSnap.exists()) {
        const matchData = mSnap.data() as Match;
        const tRef = doc(db, 'tournaments', matchData.tournamentId);
        const tSnap = await getDoc(tRef);
        if (tSnap.exists()) {
          const tournament = tSnap.data() as Tournament;
          if (!tournament.scoringConfig?.rewardRateLocked) {
            await updateDoc(tRef, {
              scoringConfig: {
                ...tournament.scoringConfig,
                rewardRateLocked: true,
              },
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `matches/${matchId}`);
  }
}

export async function saveRoomCredentials(
  matchId: string,
  adminUid: string,
  credentials: {
    roomId: string;
    roomPassword: string;
    releaseNotes?: string;
    publishNow: boolean;
  }
): Promise<void> {
  const cleanRoomId = credentials.roomId.trim().slice(0, 64);
  const cleanPassword = credentials.roomPassword.trim().slice(0, 64);
  if (!cleanRoomId || !cleanPassword) {
    throw new Error('Both Room ID and Room Password are required.');
  }

  try {
    await setDoc(doc(db, 'matches', matchId, 'private', 'room'), {
      roomId: cleanRoomId,
      roomPassword: cleanPassword,
      releaseNotes: (credentials.releaseNotes || '').trim().slice(0, 300),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'matches', matchId), {
      roomPublished: credentials.publishNow,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `matches/${matchId}/private/room`);
  }
}

export async function getPrivateRoomCredentials(matchId: string): Promise<MatchRoomCredentials | null> {
  try {
    const snap = await getDoc(doc(db, 'matches', matchId, 'private', 'room'));
    return snap.exists() ? (snap.data() as MatchRoomCredentials) : null;
  } catch (err) {
    // Expected permission denied if user is not eligible or room not yet published
    if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
      return null;
    }
    handleFirestoreError(err, OperationType.GET, `matches/${matchId}/private/room`);
  }
}

export function calculateScoreFromConfig(
  kills: number,
  placement: number,
  bonusPoints: number,
  config: ScoringConfig
): {
  killPoints: number;
  placementPoints: number;
  bonusPoints: number;
  totalPoints: number;
} {
  const safeKills = Number.isFinite(Number(kills))
    ? Math.max(0, Math.min(100, Math.floor(Number(kills))))
    : 0;
  const safePlacement = Number.isFinite(Number(placement))
    ? Math.max(1, Math.min(200, Math.floor(Number(placement))))
    : 1;
  const safeBonus = Number.isFinite(Number(bonusPoints))
    ? Math.max(0, Math.min(10000, Math.floor(Number(bonusPoints))))
    : 0;
  const killMultiplier = Number.isFinite(Number(config.killPoints))
    ? Math.max(0, Math.floor(Number(config.killPoints)))
    : 0;
  const killPoints = Math.min(10000, safeKills * killMultiplier);
  const rawPlacementPts = Number(config.placementPoints?.[String(safePlacement)] || 0);
  const placementPoints = Number.isFinite(rawPlacementPts)
    ? Math.max(0, Math.min(10000, Math.floor(rawPlacementPts)))
    : 0;
  const totalPoints = killPoints + placementPoints + safeBonus;
  return { killPoints, placementPoints, bonusPoints: safeBonus, totalPoints };
}

export async function uploadResultScreenshot(
  matchId: string,
  uid: string,
  file: File
): Promise<string> {
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(file.name || '');
  if (!isImage) {
    throw new Error('Screenshot must be PNG, JPEG, or WebP.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Screenshot must be 4MB or smaller.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const storageRef = ref(storage, `screenshots/${matchId}/${uid}/result_${Date.now()}.${ext}`);
  try {
    await Promise.race([
      uploadBytes(storageRef, file, { contentType: file.type || 'image/jpeg' }),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('Storage upload timed out')), 5000)
      ),
    ]);
    return await getDownloadURL(storageRef);
  } catch (err) {
    console.warn('Screenshot upload error:', err);
    throw new Error('Could not upload screenshot right now. Please submit your score without the screenshot.');
  }
}

export async function submitMatchResult(params: {
  tournamentId: string;
  tournamentName: string;
  matchId: string;
  participantId: string;
  participantName: string;
  user: UserProfile;
  kills: number;
  placement: number;
  scoringConfig: ScoringConfig;
  screenshotFile?: File | null;
}): Promise<string> {
  const id = `res_${params.matchId}_${params.participantId}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  let screenshotUrl = '';
  if (params.screenshotFile) {
    screenshotUrl = await uploadResultScreenshot(params.matchId, params.user.uid, params.screenshotFile);
  }

  const safeKills = Number.isFinite(Number(params.kills))
    ? Math.max(0, Math.min(100, Math.floor(Number(params.kills))))
    : 0;
  const safePlacement = Number.isFinite(Number(params.placement))
    ? Math.max(1, Math.min(200, Math.floor(Number(params.placement))))
    : 1;
  const calc = calculateScoreFromConfig(safeKills, safePlacement, 0, params.scoringConfig);

  try {
    await setDoc(doc(db, 'results', id), {
      id,
      tournamentId: params.tournamentId,
      tournamentName: params.tournamentName.slice(0, 120),
      matchId: params.matchId,
      participantId: params.participantId,
      participantName: params.participantName.slice(0, 80),
      submittedBy: params.user.uid,
      kills: safeKills,
      placement: safePlacement,
      killPoints: calc.killPoints,
      placementPoints: calc.placementPoints,
      bonusPoints: calc.bonusPoints,
      totalPoints: calc.totalPoints,
      screenshotUrl,
      status: 'pending' as ResultStatus,
      verifiedBy: null,
      scoreHistory: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `results/${id}`);
  }
}

export async function listResultsForMatch(matchId: string): Promise<MatchResult[]> {
  try {
    const q = query(
      collection(db, 'results'),
      where('status', '==', 'published'),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MatchResult)
      .filter((r) => r.matchId === matchId)
      .sort((a, b) => b.totalPoints - a.totalPoints);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'results');
  }
}

export async function listAllResultsForAdmin(maxCount = 60): Promise<MatchResult[]> {
  try {
    const q = query(collection(db, 'results'), orderBy('createdAt', 'desc'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchResult);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'results');
  }
}

export async function listPublishedResults(maxCount = 50): Promise<MatchResult[]> {
  try {
    const q = query(
      collection(db, 'results'),
      where('status', '==', 'published'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchResult);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'results');
  }
}

export async function listMySubmittedResults(uid: string): Promise<MatchResult[]> {
  try {
    const q = query(
      collection(db, 'results'),
      where('submittedBy', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchResult);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'results');
  }
}

export async function adminUpdateResultAndVerify(params: {
  result: MatchResult;
  adminUid: string;
  kills: number;
  placement: number;
  bonusPoints: number;
  scoringConfig: ScoringConfig;
  nextStatus: ResultStatus;
  reason: string;
}): Promise<MatchResult> {
  const safeKills = Number.isFinite(Number(params.kills))
    ? Math.max(0, Math.min(100, Math.floor(Number(params.kills))))
    : 0;
  const safePlacement = Number.isFinite(Number(params.placement))
    ? Math.max(1, Math.min(200, Math.floor(Number(params.placement))))
    : 1;
  const safeBonus = Number.isFinite(Number(params.bonusPoints))
    ? Math.max(0, Math.min(10000, Math.floor(Number(params.bonusPoints))))
    : 0;

  const calc = calculateScoreFromConfig(
    safeKills,
    safePlacement,
    safeBonus,
    params.scoringConfig
  );

  const auditEntry: ScoreAuditEntry = {
    editedBy: params.adminUid,
    previousTotal: params.result.totalPoints,
    newTotal: calc.totalPoints,
    reason: params.reason.trim() || `Status updated to ${params.nextStatus}`,
    timestamp: new Date().toISOString(),
  };

  const nextHistory = [...(params.result.scoreHistory || []), auditEntry].slice(-30);

  try {
    await updateDoc(doc(db, 'results', params.result.id), {
      kills: safeKills,
      placement: safePlacement,
      killPoints: calc.killPoints,
      placementPoints: calc.placementPoints,
      bonusPoints: calc.bonusPoints,
      totalPoints: calc.totalPoints,
      status: params.nextStatus,
      verifiedBy: params.adminUid,
      scoreHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(doc(db, 'results', params.result.id));
    const updatedResult = updatedSnap.data() as MatchResult;

    if (params.nextStatus === 'verified' || params.nextStatus === 'published') {
      try {
        const tSnap = await getDoc(doc(db, 'tournaments', updatedResult.tournamentId));
        const tournamentRate = tSnap.exists()
          ? Number((tSnap.data() as Tournament).scoringConfig?.perKillRewardInr || 0)
          : Number(params.scoringConfig?.perKillRewardInr || 0);
        if (tournamentRate > 0) {
          const mSnap = await getDoc(doc(db, 'matches', updatedResult.matchId));
          const matchNumber = mSnap.exists() ? (mSnap.data() as Match).matchNumber : undefined;
          await upsertKillRewardRequestFromResult({
            result: updatedResult,
            perKillRateInr: tournamentRate,
            matchNumber,
          });
        }
      } catch (syncErr) {
        console.warn('Kill reward request sync deferred:', syncErr);
      }
    }

    return updatedResult;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `results/${params.result.id}`);
  }
}
