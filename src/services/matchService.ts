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
  UserProfile,
} from '../types';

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
      where('tournamentId', '==', tournamentId),
      where('status', 'in', PUBLIC_MATCH_STATUSES),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Match)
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
  try {
    await setDoc(doc(db, 'matches', id), {
      id,
      tournamentId: input.tournamentId,
      tournamentName: input.tournamentName.slice(0, 120),
      matchNumber: Math.max(1, Math.floor(input.matchNumber)),
      roundName: input.roundName.trim().slice(0, 60),
      map: input.map.trim().slice(0, 40),
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime,
      roomReleaseAt: input.roomReleaseAt || '',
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
  try {
    await setDoc(doc(db, 'matches', matchId, 'private', 'room'), {
      roomId: credentials.roomId.trim().slice(0, 64),
      roomPassword: credentials.roomPassword.trim().slice(0, 64),
      releaseNotes: (credentials.releaseNotes || '').trim().slice(0, 300),
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'matches', matchId), {
      roomPublished: credentials.publishNow,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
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
  const safeKills = Math.max(0, Math.floor(kills));
  const safePlacement = Math.max(1, Math.floor(placement));
  const safeBonus = Math.max(0, Math.floor(bonusPoints));
  const killPoints = safeKills * Math.max(0, config.killPoints || 0);
  const placementPoints = Math.max(0, config.placementPoints?.[String(safePlacement)] || 0);
  const totalPoints = killPoints + placementPoints + safeBonus;
  return { killPoints, placementPoints, bonusPoints: safeBonus, totalPoints };
}

export async function uploadResultScreenshot(
  matchId: string,
  uid: string,
  file: File
): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Screenshot must be PNG, JPEG, or WebP.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Screenshot must be 4MB or smaller.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const storageRef = ref(storage, `screenshots/${matchId}/${uid}/result_${Date.now()}.${ext}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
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

  const calc = calculateScoreFromConfig(params.kills, params.placement, 0, params.scoringConfig);

  try {
    await setDoc(doc(db, 'results', id), {
      id,
      tournamentId: params.tournamentId,
      tournamentName: params.tournamentName.slice(0, 120),
      matchId: params.matchId,
      participantId: params.participantId,
      participantName: params.participantName.slice(0, 80),
      submittedBy: params.user.uid,
      kills: Math.max(0, Math.floor(params.kills)),
      placement: Math.max(1, Math.floor(params.placement)),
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
      where('matchId', '==', matchId),
      where('status', '==', 'published'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MatchResult)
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
  const calc = calculateScoreFromConfig(
    params.kills,
    params.placement,
    params.bonusPoints,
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
      kills: Math.max(0, Math.floor(params.kills)),
      placement: Math.max(1, Math.floor(params.placement)),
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
    return updatedSnap.data() as MatchResult;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `results/${params.result.id}`);
  }
}
