import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  query,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase/config';
import { TOURNAMENT_BANNERS } from '../assets/media';
import {
  Match,
  Registration,
  ScoringConfig,
  Team,
  TeamFormat,
  Tournament,
  TournamentStatus,
  TournamentWinner,
  UserProfile,
} from '../types';
import { adminAdjustVirtualPoints } from './walletService';
import { recalculateLeaderboardsFromVerifiedResults } from './leaderboardService';
import { upsertKillRewardRequestFromResult } from './killRewardService';
import { checkRegistrationWindow } from '../utils/tournamentRules';
import { isValidBannerImageSource } from './bannerService';

export { TOURNAMENT_BANNERS, checkRegistrationWindow };

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  killPoints: 10,
  bonusPoints: 25,
  perKillRewardInr: 0,
  rewardRateLocked: false,
  placementPoints: {
    '1': 150,
    '2': 110,
    '3': 85,
    '4': 65,
    '5': 50,
    '6': 40,
    '7': 30,
    '8': 20,
    '9': 15,
    '10': 10,
  },
};

export const PUBLIC_TOURNAMENT_STATUSES: TournamentStatus[] = [
  'upcoming',
  'registration_open',
  'full',
  'registration_closed',
  'live',
  'completed',
  'cancelled',
];

export async function listTournaments(maxCount = 50): Promise<Tournament[]> {
  try {
    const q = query(
      collection(db, 'tournaments'),
      where('status', 'in', PUBLIC_TOURNAMENT_STATUSES),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Tournament)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tournaments');
  }
}

export async function listAllTournamentsForAdmin(maxCount = 100): Promise<Tournament[]> {
  try {
    const q = query(collection(db, 'tournaments'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Tournament)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tournaments');
  }
}

export async function getTournamentById(tournamentId: string): Promise<Tournament | null> {
  try {
    const snap = await getDoc(doc(db, 'tournaments', tournamentId));
    return snap.exists() ? (snap.data() as Tournament) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `tournaments/${tournamentId}`);
  }
}

export async function createTournament(
  adminUid: string,
  input: {
    name: string;
    description: string;
    bannerUrl?: string;
    game: string;
    gameMode: string;
    teamFormat: TeamFormat;
    map: string;
    entryCostPoints?: number;
    minTeamSize?: number;
    maxTeamSize?: number;
    requireApproval?: boolean;
    maxSlots: number;
    registrationStart: string;
    registrationDeadline: string;
    matchDate: string;
    matchTime: string;
    rules: string[];
    scoringConfig: ScoringConfig;
    rewardPoolPoints: number;
    prizeInfo?: string;
    rewardBadges?: string[];
    rewardAchievements?: string[];
    status: TournamentStatus;
    featured: boolean;
    isDemo?: boolean;
  }
): Promise<string> {
  const id = `trn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanName = input.name.trim().slice(0, 120);
  if (cleanName.length < 3) {
    throw new Error('Tournament name must be at least 3 characters.');
  }
  const cleanGame = (input.game || 'Free Fire').trim().slice(0, 40) || 'Free Fire';
  const cleanMode = (input.gameMode || 'BR').trim().slice(0, 60);
  if (cleanMode.length < 2) {
    throw new Error('Game mode must be at least 2 characters.');
  }
  const cleanMap = (input.map || 'Bermuda').trim().slice(0, 40);
  if (cleanMap.length < 2) {
    throw new Error('Map name must be at least 2 characters.');
  }

  const rawBanner = input.bannerUrl?.trim() || '';
  const bannerUrl = rawBanner
    ? rawBanner
    : TOURNAMENT_BANNERS[cleanMap] || TOURNAMENT_BANNERS.Arena;
  if (bannerUrl && !isValidBannerImageSource(bannerUrl)) {
    throw new Error('Banner must be an uploaded PNG/JPEG/WebP image or a valid https:// URL.');
  }

  const rawEntryCost = Number(input.entryCostPoints ?? 0);
  const entryCostPoints = Number.isFinite(rawEntryCost)
    ? Math.max(0, Math.min(1000000, Math.floor(rawEntryCost)))
    : 0;
  const defaultSize = input.teamFormat === 'solo' ? 1 : input.teamFormat === 'duo' ? 2 : 4;
  const rawMinTeam = Number(input.minTeamSize ?? defaultSize);
  const minTeamSize = Number.isFinite(rawMinTeam)
    ? Math.max(1, Math.min(4, Math.floor(rawMinTeam)))
    : defaultSize;
  const rawMaxTeam = Number(input.maxTeamSize ?? defaultSize);
  const maxTeamSize = Number.isFinite(rawMaxTeam)
    ? Math.max(minTeamSize, Math.min(4, Math.floor(rawMaxTeam)))
    : Math.max(minTeamSize, defaultSize);
  const rawMaxSlots = Number(input.maxSlots);
  const maxSlots = Number.isFinite(rawMaxSlots)
    ? Math.max(2, Math.min(200, Math.floor(rawMaxSlots)))
    : 12;
  const rawRewardPool = Number(input.rewardPoolPoints ?? 0);
  const rewardPoolPoints = Number.isFinite(rawRewardPool)
    ? Math.max(0, Math.min(1000000, Math.floor(rawRewardPool)))
    : 0;
  const safeKillPts = Number.isFinite(Number(input.scoringConfig?.killPoints))
    ? Math.max(0, Math.floor(Number(input.scoringConfig.killPoints)))
    : DEFAULT_SCORING_CONFIG.killPoints;
  const safeBonusPts = Number.isFinite(Number(input.scoringConfig?.bonusPoints))
    ? Math.max(0, Math.floor(Number(input.scoringConfig.bonusPoints)))
    : 0;
  const safePerKillReward = Number.isFinite(Number(input.scoringConfig?.perKillRewardInr))
    ? Math.max(0, Math.min(10000, Math.floor(Number(input.scoringConfig.perKillRewardInr))))
    : 0;

  try {
    await setDoc(doc(db, 'tournaments', id), {
      id,
      name: cleanName,
      description: input.description.trim().slice(0, 2000),
      bannerUrl,
      game: cleanGame,
      gameMode: cleanMode,
      teamFormat: input.teamFormat,
      map: cleanMap,
      entryType: entryCostPoints > 0 ? 'virtual_points' : 'free',
      entryCostPoints,
      minTeamSize,
      maxTeamSize,
      requireApproval: Boolean(input.requireApproval),
      maxSlots,
      registeredCount: 0,
      registrationStart: (input.registrationStart || '').trim().slice(0, 40),
      registrationDeadline: (input.registrationDeadline || '').trim().slice(0, 40),
      matchDate: (input.matchDate || '').trim().slice(0, 20),
      matchTime: (input.matchTime || '').trim().slice(0, 20),
      rules: input.rules.filter(Boolean).slice(0, 30),
      scoringConfig: {
        ...input.scoringConfig,
        killPoints: safeKillPts,
        bonusPoints: safeBonusPts,
        perKillRewardInr: safePerKillReward,
        rewardRateLocked:
          input.status === 'live' || input.status === 'completed'
            ? true
            : Boolean(input.scoringConfig?.rewardRateLocked),
      },
      rewardPoolPoints,
      prizeInfo: (input.prizeInfo || '').trim().slice(0, 500),
      rewardBadges: (input.rewardBadges || []).filter(Boolean).slice(0, 20),
      rewardAchievements: (input.rewardAchievements || []).filter(Boolean).slice(0, 20),
      status: input.status,
      featured: input.featured,
      isDemo: Boolean(input.isDemo),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `tournaments/${id}`);
  }
}

export async function updateTournament(
  tournamentId: string,
  updates: Partial<
    Pick<
      Tournament,
      | 'name'
      | 'description'
      | 'bannerUrl'
      | 'gameMode'
      | 'teamFormat'
      | 'map'
      | 'entryType'
      | 'entryCostPoints'
      | 'minTeamSize'
      | 'maxTeamSize'
      | 'requireApproval'
      | 'maxSlots'
      | 'registrationStart'
      | 'registrationDeadline'
      | 'matchDate'
      | 'matchTime'
      | 'rules'
      | 'scoringConfig'
      | 'rewardPoolPoints'
      | 'prizeInfo'
      | 'rewardBadges'
      | 'rewardAchievements'
      | 'status'
      | 'featured'
    >
  >
): Promise<void> {
  try {
    const cleanUpdates: Record<string, unknown> = { ...updates };
    if (typeof updates.name === 'string') {
      const trimmed = updates.name.trim().slice(0, 120);
      if (trimmed.length < 3) {
        throw new Error('Tournament name must be at least 3 characters.');
      }
      cleanUpdates.name = trimmed;
    }
    if (typeof updates.description === 'string') {
      cleanUpdates.description = updates.description.trim().slice(0, 2000);
    }
    if (typeof updates.bannerUrl === 'string') {
      const trimmedBanner = updates.bannerUrl.trim();
      if (trimmedBanner && !isValidBannerImageSource(trimmedBanner)) {
        throw new Error('Banner must be an uploaded PNG/JPEG/WebP image or a valid https:// URL.');
      }
      cleanUpdates.bannerUrl = trimmedBanner;
    }
    if (typeof updates.gameMode === 'string') {
      const trimmedMode = updates.gameMode.trim().slice(0, 60);
      if (trimmedMode.length < 2) {
        throw new Error('Game mode must be at least 2 characters.');
      }
      cleanUpdates.gameMode = trimmedMode;
    }
    if (typeof updates.map === 'string') {
      const trimmedMap = updates.map.trim().slice(0, 40);
      if (trimmedMap.length < 2) {
        throw new Error('Map name must be at least 2 characters.');
      }
      cleanUpdates.map = trimmedMap;
    }
    if (typeof updates.registrationStart === 'string') {
      cleanUpdates.registrationStart = updates.registrationStart.trim().slice(0, 40);
    }
    if (typeof updates.registrationDeadline === 'string') {
      cleanUpdates.registrationDeadline = updates.registrationDeadline.trim().slice(0, 40);
    }
    if (typeof updates.matchDate === 'string') {
      cleanUpdates.matchDate = updates.matchDate.trim().slice(0, 20);
    }
    if (typeof updates.matchTime === 'string') {
      cleanUpdates.matchTime = updates.matchTime.trim().slice(0, 20);
    }
    if (Array.isArray(updates.rules)) {
      cleanUpdates.rules = updates.rules.filter(Boolean).slice(0, 30);
    }
    if (Array.isArray(updates.rewardBadges)) {
      cleanUpdates.rewardBadges = updates.rewardBadges.filter(Boolean).slice(0, 20);
    }
    if (Array.isArray(updates.rewardAchievements)) {
      cleanUpdates.rewardAchievements = updates.rewardAchievements.filter(Boolean).slice(0, 20);
    }
    if (typeof updates.prizeInfo === 'string') {
      cleanUpdates.prizeInfo = updates.prizeInfo.trim().slice(0, 500);
    }
    if (typeof updates.maxSlots === 'number') {
      const nextSlots = Number.isFinite(updates.maxSlots)
        ? Math.max(2, Math.min(200, Math.floor(updates.maxSlots)))
        : 2;
      const tSnap = await getDoc(doc(db, 'tournaments', tournamentId));
      if (tSnap.exists()) {
        const currentRegCount = (tSnap.data() as Tournament).registeredCount || 0;
        if (nextSlots < currentRegCount) {
          throw new Error(
            `Slots cannot be lower than current registered count (${currentRegCount}).`
          );
        }
      }
      cleanUpdates.maxSlots = nextSlots;
    }
    if (typeof updates.rewardPoolPoints === 'number') {
      cleanUpdates.rewardPoolPoints = Number.isFinite(updates.rewardPoolPoints)
        ? Math.max(0, Math.min(1000000, Math.floor(updates.rewardPoolPoints)))
        : 0;
    }
    if (typeof updates.minTeamSize === 'number') {
      cleanUpdates.minTeamSize = Number.isFinite(updates.minTeamSize)
        ? Math.max(1, Math.min(4, Math.floor(updates.minTeamSize)))
        : 1;
    }
    if (typeof updates.maxTeamSize === 'number') {
      const minSize = typeof cleanUpdates.minTeamSize === 'number' ? cleanUpdates.minTeamSize : 1;
      cleanUpdates.maxTeamSize = Number.isFinite(updates.maxTeamSize)
        ? Math.max(minSize, Math.min(4, Math.floor(updates.maxTeamSize)))
        : minSize;
    }
    if (typeof updates.entryCostPoints === 'number') {
      const cost = Number.isFinite(updates.entryCostPoints)
        ? Math.max(0, Math.min(1000000, Math.floor(updates.entryCostPoints)))
        : 0;
      cleanUpdates.entryCostPoints = cost;
      cleanUpdates.entryType = cost > 0 ? 'virtual_points' : 'free';
    }
    const existingSnap = await getDoc(doc(db, 'tournaments', tournamentId));
    const existingTournament = existingSnap.exists() ? (existingSnap.data() as Tournament) : null;

    if (updates.scoringConfig) {
      const nextKillPts = Number.isFinite(Number(updates.scoringConfig.killPoints))
        ? Math.max(0, Math.floor(Number(updates.scoringConfig.killPoints)))
        : DEFAULT_SCORING_CONFIG.killPoints;
      const nextBonusPts = Number.isFinite(Number(updates.scoringConfig.bonusPoints))
        ? Math.max(0, Math.floor(Number(updates.scoringConfig.bonusPoints)))
        : 0;
      const nextPerKillInr = Number.isFinite(Number(updates.scoringConfig.perKillRewardInr))
        ? Math.max(0, Math.min(10000, Math.floor(Number(updates.scoringConfig.perKillRewardInr))))
        : Number(existingTournament?.scoringConfig?.perKillRewardInr || 0);

      if (existingTournament?.scoringConfig?.rewardRateLocked) {
        const prevKillPts = existingTournament.scoringConfig.killPoints ?? DEFAULT_SCORING_CONFIG.killPoints;
        const prevPerKillInr = existingTournament.scoringConfig.perKillRewardInr ?? 0;
        if (nextKillPts !== prevKillPts || nextPerKillInr !== prevPerKillInr) {
          throw new Error(
            'Per-kill reward rate and kill scoring are locked once a match is live or completed.'
          );
        }
      }

      cleanUpdates.scoringConfig = {
        ...updates.scoringConfig,
        killPoints: nextKillPts,
        bonusPoints: nextBonusPts,
        perKillRewardInr: nextPerKillInr,
        rewardRateLocked:
          Boolean(existingTournament?.scoringConfig?.rewardRateLocked) ||
          updates.status === 'live' ||
          updates.status === 'completed',
      };
    } else if (
      existingTournament &&
      (updates.status === 'live' || updates.status === 'completed') &&
      !existingTournament.scoringConfig?.rewardRateLocked
    ) {
      cleanUpdates.scoringConfig = {
        ...existingTournament.scoringConfig,
        rewardRateLocked: true,
      };
    }
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      ...cleanUpdates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournamentId}`);
  }
}

export async function deleteTournament(tournamentId: string): Promise<void> {
  try {
    const tSnap = await getDoc(doc(db, 'tournaments', tournamentId));
    if (tSnap.exists()) {
      const trn = tSnap.data() as Tournament;
      if (
        (trn.registeredCount || 0) > 0 &&
        trn.status !== 'cancelled' &&
        trn.status !== 'completed'
      ) {
        throw new Error(
          'Cannot delete an active tournament with registered players. Cancel & refund entries first.'
        );
      }
    }
    await deleteDoc(doc(db, 'tournaments', tournamentId));
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.DELETE, `tournaments/${tournamentId}`);
  }
}

export async function joinTournamentAtomic(params: {
  tournamentId: string;
  user: UserProfile;
  team?: Team | null;
  freeFireIgn?: string;
  freeFireUid?: string;
}): Promise<Registration> {
  const { tournamentId, user, team } = params;
  const cleanIgn = (params.freeFireIgn ?? user.freeFireIgn ?? '').trim();
  const cleanFfUid = (params.freeFireUid ?? user.freeFireUid ?? '').trim();

  if (cleanIgn.length < 2 || cleanIgn.length > 40) {
    throw new Error('Please enter your Free Fire Username (2–40 characters).');
  }
  if (cleanFfUid.length < 5 || cleanFfUid.length > 24) {
    throw new Error('Please enter a valid Free Fire UID (5–24 characters).');
  }

  if (user.status !== 'active') {
    throw new Error('Your account is currently suspended and cannot register for tournaments.');
  }

  const tRef = doc(db, 'tournaments', tournamentId);
  const registrationId =
    team ? `${tournamentId}_${team.id}` : `${tournamentId}_${user.uid}`;
  const regRef = doc(db, 'registrations', registrationId);
  const walletRef = doc(db, 'virtualWallets', user.uid);
  const txId = `entry_${tournamentId}_${user.uid}`;
  const txRef = doc(db, 'walletTransactions', txId);

  try {
    const result = await runTransaction(db, async (tx) => {
      // 1. ALL READS FIRST (Firestore transaction requirement)
      const tSnap = await tx.get(tRef);
      if (!tSnap.exists()) {
        throw new Error('Tournament does not exist.');
      }
      const tournament = tSnap.data() as Tournament;

      if (tournament.status !== 'registration_open') {
        throw new Error(`Registration is currently closed (status: ${tournament.status.replace(/_/g, ' ')}).`);
      }
      const windowCheck = checkRegistrationWindow(
        tournament.registrationStart,
        tournament.registrationDeadline
      );
      if (!windowCheck.allowed) {
        throw new Error(windowCheck.reason || 'Registration window is closed.');
      }
      if (tournament.registeredCount >= tournament.maxSlots) {
        throw new Error('Tournament is already full.');
      }

      const defaultSize =
        tournament.teamFormat === 'duo' ? 2 : tournament.teamFormat === 'squad' ? 4 : 1;
      const minSize = Math.max(1, tournament.minTeamSize ?? defaultSize);
      const maxSize = Math.max(minSize, tournament.maxTeamSize ?? defaultSize);

      let memberIds: string[] = [user.uid];
      let participantName = cleanIgn || user.username;

      if (tournament.teamFormat === 'solo') {
        if (team) {
          throw new Error('Solo tournaments require individual entry without a team.');
        }
      } else {
        if (!team) {
          throw new Error(
            `Please select a ${tournament.teamFormat.toUpperCase()} team before registering.`
          );
        }
        if (team.leaderId !== user.uid) {
          throw new Error('Only the team leader can register the team.');
        }
        if (team.format !== tournament.teamFormat) {
          throw new Error(
            `Team format (${team.format}) does not match tournament format (${tournament.teamFormat}).`
          );
        }
        if (team.memberIds.length < minSize || team.memberIds.length > maxSize) {
          throw new Error(
            minSize === maxSize
              ? `${tournament.teamFormat.toUpperCase()} registration requires exactly ${minSize} team members (currently ${team.memberIds.length}).`
              : `${tournament.teamFormat.toUpperCase()} registration requires ${minSize}–${maxSize} team members (currently ${team.memberIds.length}).`
          );
        }
        memberIds = team.memberIds;
        participantName = `[${team.tag}] ${team.name}`;
      }

      const existingReg = await tx.get(regRef);
      if (existingReg.exists()) {
        const prevReg = existingReg.data() as Registration;
        if (prevReg.status === 'cancelled' || prevReg.approvalStatus === 'rejected') {
          throw new Error(
            'Your previous registration for this tournament was rejected or cancelled.'
          );
        }
        throw new Error('Already registered for this tournament.');
      }

      for (const memberUid of memberIds) {
        const lockRef = doc(db, 'tournamentParticipants', `${tournamentId}_${memberUid}`);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists()) {
          throw new Error('One or more participants are already registered in this tournament.');
        }
      }

      const entryCost = Math.max(0, Math.floor(tournament.entryCostPoints || 0));
      let prevWalletAvailable = 0;
      let nextWalletAvailable = 0;
      let nextWalletSpent = 0;

      if (entryCost > 0) {
        const wSnap = await tx.get(walletRef);
        const existingTx = await tx.get(txRef);
        if (existingTx.exists()) {
          throw new Error('Duplicate registration transaction detected.');
        }
        if (!wSnap.exists()) {
          throw new Error(
            `Insufficient wallet balance. You have ₹0, but ₹${entryCost} is required to enter.`
          );
        }
        const walletData = wSnap.data() as {
          availablePoints: number;
          reservedPoints?: number;
          earnedPoints: number;
          spentPoints: number;
        };
        if (walletData.availablePoints < entryCost) {
          throw new Error(
            `Insufficient wallet balance (₹${walletData.availablePoints} available, ₹${entryCost} required).`
          );
        }
        prevWalletAvailable = walletData.availablePoints;
        nextWalletAvailable = walletData.availablePoints - entryCost;
        nextWalletSpent = (walletData.spentPoints || 0) + entryCost;
        if (nextWalletAvailable < 0) {
          throw new Error('Wallet balance cannot become negative.');
        }
      }

      // 2. ALL WRITES AFTER READS
      const nextCount = tournament.registeredCount + 1;
      const nextStatus: TournamentStatus =
        nextCount >= tournament.maxSlots ? 'full' : 'registration_open';

      const regDoc: Record<string, unknown> = {
        id: registrationId,
        tournamentId,
        tournamentName: tournament.name.slice(0, 120),
        teamFormat: tournament.teamFormat,
        userId: user.uid,
        leaderId: user.uid,
        teamId: team ? team.id : null,
        participantName: participantName.slice(0, 80),
        freeFireIgn: cleanIgn.slice(0, 40),
        freeFireUid: cleanFfUid.slice(0, 24),
        memberIds,
        slotNumber: nextCount,
        status: 'confirmed',
        approvalStatus: tournament.requireApproval ? 'pending' : 'approved',
        entryCostPaid: entryCost,
        createdAt: serverTimestamp(),
      };

      tx.set(regRef, regDoc);

      for (const memberUid of memberIds) {
        const lockRef = doc(db, 'tournamentParticipants', `${tournamentId}_${memberUid}`);
        tx.set(lockRef, {
          tournamentId,
          userId: memberUid,
          registrationId,
          teamId: team ? team.id : null,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(tRef, {
        registeredCount: nextCount,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      if (entryCost > 0) {
        tx.update(walletRef, {
          availablePoints: nextWalletAvailable,
          spentPoints: nextWalletSpent,
          lastTransactionId: txId,
          updatedAt: serverTimestamp(),
        });

        tx.set(txRef, {
          id: txId,
          userId: user.uid,
          type: 'tournament_entry',
          amount: -entryCost,
          balanceAfter: nextWalletAvailable,
          currency: 'INR',
          direction: 'debit',
          previousBalance: prevWalletAvailable,
          updatedBalance: nextWalletAvailable,
          paymentReference: registrationId.slice(0, 128),
          status: 'completed',
          idempotencyKey: txId,
          description: `Tournament entry: ${tournament.name}`.slice(0, 240),
          referenceId: registrationId,
          tournamentId,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }

      return regDoc as unknown as Registration;
    });

    // Dispatch registration confirmation notification (best-effort)
    const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: user.uid,
        type: 'registration',
        title:
          result.approvalStatus === 'pending'
            ? 'Registration Submitted (Pending Approval)'
            : 'Registration Confirmed',
        message: `Slot #${result.slotNumber} reserved for ${result.tournamentName}${
          result.entryCostPaid ? ` (₹${result.entryCostPaid} entry)` : ''
        }.`,
        link: `/tournaments/${tournamentId}`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }

    return result;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `registrations/${registrationId}`);
  }
}

export async function adminReviewRegistration(params: {
  registration: Registration;
  decision: 'approved' | 'rejected';
  adminUid: string;
  reason?: string;
}): Promise<void> {
  const { registration, decision, adminUid, reason } = params;
  const regRef = doc(db, 'registrations', registration.id);
  const tRef = doc(db, 'tournaments', registration.tournamentId);
  const walletRef = doc(db, 'virtualWallets', registration.userId);
  const refundAmount = Math.max(0, Math.floor(registration.entryCostPaid || 0));

  try {
    await runTransaction(db, async (tx) => {
      const regSnap = await tx.get(regRef);
      if (!regSnap.exists()) {
        throw new Error('Registration record not found.');
      }
      const latestReg = regSnap.data() as Registration;
      if (latestReg.approvalStatus === decision) {
        return;
      }
      if (latestReg.status === 'cancelled' || latestReg.approvalStatus === 'rejected') {
        throw new Error(
          'Rejected registrations cannot be re-approved. Ask the player to register again.'
        );
      }

      if (decision === 'approved') {
        tx.update(regRef, {
          status: 'confirmed',
          approvalStatus: 'approved',
          rejectionReason: '',
          reviewedBy: adminUid,
        });
        return;
      }

      // Rejecting: ALL READS BEFORE WRITES
      const refundTxId = `reg_reject_refund_${latestReg.id}`.slice(0, 128);
      const refundTxRef = doc(db, 'walletTransactions', refundTxId);

      const tSnap = await tx.get(tRef);
      const wSnap = refundAmount > 0 ? await tx.get(walletRef) : null;
      const existingRefundSnap = refundAmount > 0 ? await tx.get(refundTxRef) : null;

      tx.update(regRef, {
        status: 'cancelled',
        approvalStatus: 'rejected',
        rejectionReason: (reason || 'Rejected by tournament administrator').trim().slice(0, 300),
        reviewedBy: adminUid,
      });

      if (tSnap.exists()) {
        const trn = tSnap.data() as Tournament;
        const nextCount = Math.max(0, trn.registeredCount - 1);
        const nextStatus: TournamentStatus =
          trn.status === 'full' && nextCount < trn.maxSlots ? 'registration_open' : trn.status;
        tx.update(tRef, {
          registeredCount: nextCount,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }

      for (const memberUid of latestReg.memberIds || []) {
        tx.delete(doc(db, 'tournamentParticipants', `${latestReg.tournamentId}_${memberUid}`));
      }

      if (refundAmount > 0 && !existingRefundSnap?.exists()) {
        const wData = wSnap?.exists()
          ? (wSnap.data() as { availablePoints: number; reservedPoints?: number; earnedPoints: number; spentPoints: number })
          : { availablePoints: 0, reservedPoints: 0, earnedPoints: 0, spentPoints: 0 };
        const nextAvail = wData.availablePoints + refundAmount;
        const nextSpent = Math.max(0, (wData.spentPoints || 0) - refundAmount);

        tx.set(walletRef, {
          userId: latestReg.userId,
          availablePoints: nextAvail,
          reservedPoints: wData.reservedPoints || 0,
          earnedPoints: wData.earnedPoints,
          spentPoints: nextSpent,
          lastTransactionId: refundTxId,
          updatedAt: serverTimestamp(),
        });

        tx.set(refundTxRef, {
          id: refundTxId,
          userId: latestReg.userId,
          type: 'refund',
          amount: refundAmount,
          balanceAfter: nextAvail,
          currency: 'INR',
          direction: 'credit',
          previousBalance: wData.availablePoints,
          updatedBalance: nextAvail,
          paymentReference: latestReg.id.slice(0, 128),
          status: 'completed',
          idempotencyKey: refundTxId,
          description: `Entry refund: ${latestReg.tournamentName} (${reason || 'Registration rejected'})`.slice(
            0,
            240
          ),
          referenceId: latestReg.id,
          tournamentId: latestReg.tournamentId,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
        });
      }
    });

    // Notify player
    try {
      const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: registration.userId,
        type: 'registration',
        title: decision === 'approved' ? 'Registration Approved' : 'Registration Rejected',
        message:
          decision === 'approved'
            ? `Your entry for ${registration.tournamentName} has been approved by admins.`
            : `Your entry for ${registration.tournamentName} was rejected${
                refundAmount > 0 ? ` and ₹${refundAmount} was refunded` : ''
              }.${reason ? ` Reason: ${reason}` : ''}`,
        link: `/tournaments/${registration.tournamentId}`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `registrations/${registration.id}`);
  }
}

export async function listUserRegistrations(uid: string): Promise<Registration[]> {
  try {
    const q = query(
      collection(db, 'registrations'),
      where('memberIds', 'array-contains', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Registration);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'registrations');
  }
}

export async function listTournamentRegistrations(tournamentId: string): Promise<Registration[]> {
  try {
    const q = query(
      collection(db, 'registrations'),
      where('tournamentId', '==', tournamentId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Registration)
      .sort((a, b) => a.slotNumber - b.slotNumber);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'registrations');
  }
}

export async function checkUserParticipantInTournament(
  tournamentId: string,
  uid: string
): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'tournamentParticipants', `${tournamentId}_${uid}`));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function listTournamentWinners(tournamentId?: string): Promise<TournamentWinner[]> {
  try {
    const q = query(collection(db, 'tournamentWinners'), where('placement', '>=', 1), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as TournamentWinner)
      .filter((w) => !tournamentId || w.tournamentId === tournamentId)
      .sort((a, b) => a.placement - b.placement);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tournamentWinners');
  }
}

export async function listUserWinnerAwards(uid: string): Promise<TournamentWinner[]> {
  try {
    const q = query(
      collection(db, 'tournamentWinners'),
      where('winnerUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as TournamentWinner)
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tournamentWinners');
  }
}

export async function adminPublishTournamentWinner(params: {
  tournament: Tournament;
  winnerUid: string;
  participantName: string;
  placement: number;
  awardedPoints: number;
  awardedBadge?: string;
  awardedAchievement?: string;
  adminUid: string;
  kills?: number;
}): Promise<TournamentWinner> {
  const {
    tournament,
    winnerUid,
    participantName,
    placement,
    awardedPoints,
    awardedBadge,
    awardedAchievement,
    adminUid,
    kills = 0,
  } = params;

  const cleanPlacement = Math.max(1, Math.min(100, Math.floor(placement)));
  const cleanPoints = Math.max(0, Math.floor(awardedPoints || 0));
  const safeKills = Number.isFinite(Number(kills))
    ? Math.max(0, Math.min(100, Math.floor(Number(kills))))
    : 0;
  const winnerDocId = `win_${tournament.id}_p${cleanPlacement}_${winnerUid}`.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  ).slice(0, 128);

  const payload: Record<string, unknown> = {
    id: winnerDocId,
    tournamentId: tournament.id,
    tournamentName: tournament.name.slice(0, 120),
    placement: cleanPlacement,
    winnerUid,
    participantName: participantName.trim().slice(0, 80),
    awardedPoints: cleanPoints,
    publishedBy: adminUid,
    createdAt: serverTimestamp(),
  };
  if (awardedBadge?.trim()) payload.awardedBadge = awardedBadge.trim().slice(0, 80);
  if (awardedAchievement?.trim())
    payload.awardedAchievement = awardedAchievement.trim().slice(0, 100);

  try {
    const winnerRef = doc(db, 'tournamentWinners', winnerDocId);
    const existingWinnerSnap = await getDoc(winnerRef);
    if (existingWinnerSnap.exists()) {
      throw new Error(
        `#${cleanPlacement} Place award has already been published for ${participantName.trim()}.`
      );
    }

    // 1. Award prize payout first with deterministic idempotencyKey so transient failures never publish an unpaid winner
    if (cleanPoints > 0) {
      await adminAdjustVirtualPoints({
        targetUid: winnerUid,
        adminUid,
        amount: cleanPoints,
        type: 'reward',
        description: `#${cleanPlacement} Place Reward · ${tournament.name}`,
        referenceId: winnerDocId,
        tournamentId: tournament.id,
        idempotencyKey: `win_reward_${winnerDocId}`,
      });
    }

    await setDoc(winnerRef, payload);

    // 2. Award badges/achievements & update user career stats
    const userRef = doc(db, 'users', winnerUid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const userData = userSnap.data() as UserProfile;
      const existingAch = Array.isArray(userData.achievements) ? userData.achievements : [];
      const nextAch = [...existingAch];
      if (awardedBadge?.trim() && !nextAch.includes(awardedBadge.trim())) {
        nextAch.push(awardedBadge.trim());
      }
      if (awardedAchievement?.trim() && !nextAch.includes(awardedAchievement.trim())) {
        nextAch.push(awardedAchievement.trim());
      }
      const prevStats = userData.stats || {
        totalTournaments: 0,
        totalMatches: 0,
        totalKills: 0,
        totalWins: 0,
        totalPoints: 0,
      };
      const placementPts =
        tournament.scoringConfig?.placementPoints?.[String(cleanPlacement)] ||
        Math.max(0, 150 - (cleanPlacement - 1) * 30);
      const killPts = safeKills * (tournament.scoringConfig?.killPoints || 10);
      const earnedMatchPts = placementPts + killPts;

      await updateDoc(userRef, {
        achievements: nextAch.slice(-50),
        stats: {
          totalTournaments: prevStats.totalTournaments + 1,
          totalMatches: prevStats.totalMatches + 1,
          totalKills: prevStats.totalKills + safeKills,
          totalWins: prevStats.totalWins + (cleanPlacement === 1 ? 1 : 0),
          totalPoints: prevStats.totalPoints + earnedMatchPts,
        },
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Publish a verified leaderboard entry if tournament match exists or via direct leaderboard sync
    const matchQ = query(
      collection(db, 'matches'),
      where('tournamentId', '==', tournament.id),
      limit(1)
    );
    const matchSnap = await getDocs(matchQ);
    let matchIdForResult = '';
    if (!matchSnap.empty) {
      matchIdForResult = matchSnap.docs[0].id;
    } else {
      // Create an official Final Standings match record so results & leaderboards stay 100% deterministic
      matchIdForResult = `mtc_final_${tournament.id}`.slice(0, 128);
      const finalMatchRef = doc(db, 'matches', matchIdForResult);
      const finalMatchSnap = await getDoc(finalMatchRef);
      if (!finalMatchSnap.exists()) {
        await setDoc(finalMatchRef, {
          id: matchIdForResult,
          tournamentId: tournament.id,
          tournamentName: tournament.name.slice(0, 120),
          matchNumber: 1,
          roundName: 'Official Final Standings',
          map: tournament.map,
          scheduledDate: tournament.matchDate,
          scheduledTime: tournament.matchTime,
          roomPublished: false,
          status: 'completed',
          isDemo: tournament.isDemo,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const placementPoints =
      tournament.scoringConfig?.placementPoints?.[String(cleanPlacement)] ||
      Math.max(0, 150 - (cleanPlacement - 1) * 30);
    const killPoints = Math.max(0, Math.floor(kills)) * (tournament.scoringConfig?.killPoints || 10);
    const bonusPoints = tournament.scoringConfig?.bonusPoints || 0;
    const totalPoints = placementPoints + killPoints + bonusPoints;

    const resultId = `res_${matchIdForResult}_${winnerUid}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    const resultRef = doc(db, 'results', resultId);
    const existingResultSnap = await getDoc(resultRef);
    const existingResultData = existingResultSnap.exists()
      ? (existingResultSnap.data() as { totalPoints?: number; scoreHistory?: unknown[]; createdAt?: unknown })
      : null;

    if (existingResultSnap.exists()) {
      await updateDoc(resultRef, {
        participantName: participantName.trim().slice(0, 80),
        kills: Math.max(0, Math.floor(kills)),
        placement: cleanPlacement,
        killPoints,
        placementPoints,
        bonusPoints,
        totalPoints,
        status: 'published',
        verifiedBy: adminUid,
        scoreHistory: [
          ...(Array.isArray(existingResultData?.scoreHistory) ? existingResultData.scoreHistory : []),
          {
            editedBy: adminUid,
            previousTotal: existingResultData?.totalPoints || 0,
            newTotal: totalPoints,
            reason: `Official #${cleanPlacement} Place Winner Updated`,
            timestamp: new Date().toISOString(),
          },
        ].slice(-30),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(resultRef, {
        id: resultId,
        tournamentId: tournament.id,
        tournamentName: tournament.name.slice(0, 120),
        matchId: matchIdForResult,
        participantId: winnerUid,
        participantName: participantName.trim().slice(0, 80),
        submittedBy: winnerUid,
        kills: Math.max(0, Math.floor(kills)),
        placement: cleanPlacement,
        killPoints,
        placementPoints,
        bonusPoints,
        totalPoints,
        status: 'published',
        verifiedBy: adminUid,
        scoreHistory: [
          {
            editedBy: adminUid,
            previousTotal: 0,
            newTotal: totalPoints,
            reason: `Official #${cleanPlacement} Place Winner Published`,
            timestamp: new Date().toISOString(),
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 4. Sync pending kill reward request if tournament pays per-kill INR
    const perKillRate = Number(tournament.scoringConfig?.perKillRewardInr || 0);
    if (perKillRate > 0 && safeKills > 0) {
      const latestResultSnap = await getDoc(resultRef);
      if (latestResultSnap.exists()) {
        await upsertKillRewardRequestFromResult({
          result: latestResultSnap.data() as never,
          perKillRateInr: perKillRate,
          matchNumber: 1,
          playerName: participantName.trim(),
        }).catch(() => {});
      }
    }

    // 5. Recalculate overall, weekly, monthly, and tournament leaderboards automatically
    await recalculateLeaderboardsFromVerifiedResults();

    // 6. Notify winner with deterministic deduplication key
    try {
      const notifId = `ntf_win_${winnerDocId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: winnerUid,
        type: 'results',
        title: `Winner Rewards: #${cleanPlacement} Place`,
        message: `You placed #${cleanPlacement} in ${tournament.name}! Awarded ₹${cleanPoints}${
          awardedBadge ? ` · Badge: ${awardedBadge}` : ''
        }${awardedAchievement ? ` · Achievement: ${awardedAchievement}` : ''}.`,
        link: '/profile',
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }

    return payload as unknown as TournamentWinner;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `tournamentWinners/${winnerDocId}`);
  }
}

/**
 * Cancels a tournament and atomically refunds every paid confirmed registration using deterministic idempotency keys.
 */
export async function adminCancelTournamentWithRefunds(params: {
  tournamentId: string;
  adminUid: string;
  reason?: string;
}): Promise<{ refundedEntries: number; totalRefundedAmount: number }> {
  const { tournamentId, adminUid } = params;
  const cleanReason =
    (params.reason || 'Tournament cancelled by administrator').trim().slice(0, 300);

  try {
    const tRef = doc(db, 'tournaments', tournamentId);
    const tSnap = await getDoc(tRef);
    if (!tSnap.exists()) {
      throw new Error('Tournament not found.');
    }
    const tournament = tSnap.data() as Tournament;
    if (tournament.status === 'completed') {
      throw new Error('Completed tournaments cannot be cancelled with refunds.');
    }

    const regs = await listTournamentRegistrations(tournamentId);
    const confirmedRegs = regs.filter((r) => r.status === 'confirmed');

    let refundedEntries = 0;
    let totalRefundedAmount = 0;

    for (const reg of confirmedRegs) {
      const entryCost = Math.max(0, Math.floor(reg.entryCostPaid || 0));
      if (entryCost > 0) {
        const idemKey = `trn_cancel_refund_${reg.id}`.slice(0, 128);
        const existingTx = await getDoc(doc(db, 'walletTransactions', idemKey));
        await adminAdjustVirtualPoints({
          targetUid: reg.userId,
          adminUid,
          amount: entryCost,
          type: 'refund',
          description: `Tournament cancelled refund: ${tournament.name}`.slice(0, 240),
          referenceId: reg.id,
          tournamentId,
          idempotencyKey: idemKey,
        });
        if (!existingTx.exists()) {
          refundedEntries += 1;
          totalRefundedAmount += entryCost;
        }
      }

      const batch = writeBatch(db);
      batch.update(doc(db, 'registrations', reg.id), {
        status: 'cancelled',
        approvalStatus: 'rejected',
        rejectionReason: cleanReason,
        reviewedBy: adminUid,
      });
      for (const memberUid of reg.memberIds || [reg.userId]) {
        batch.delete(doc(db, 'tournamentParticipants', `${tournamentId}_${memberUid}`));
      }
      await batch.commit();

      try {
        const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          userId: reg.userId,
          type: 'cancellation',
          title: `Tournament Cancelled: ${tournament.name}`.slice(0, 120),
          message:
            entryCost > 0
              ? `${tournament.name} was cancelled. ₹${entryCost} entry fee has been refunded to your wallet. ${cleanReason}`
              : `${tournament.name} was cancelled. ${cleanReason}`,
          link: '/wallet',
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal notification failure
      }
    }

    await updateDoc(tRef, {
      status: 'cancelled',
      registeredCount: 0,
      updatedAt: serverTimestamp(),
    });

    return { refundedEntries, totalRefundedAmount };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `tournaments/${tournamentId}`);
  }
}

/**
 * Explicit Admin-triggered Demonstration Data Seeder.
 * Clearly labels all generated records with `isDemo: true`.
 */
export async function seedDemonstrationArena(adminProfile: UserProfile): Promise<void> {
  const demoTournaments = [
    {
      id: 'demo_trn_bermuda_squad',
      name: 'CLUTCHZONE Bermuda Vanguard Cup (Demo)',
      description:
        'Flagship community squad clash across Bermuda. Earn kill and placement points across 3 tactical drops. Demonstration event for testing.',
      bannerUrl: TOURNAMENT_BANNERS.Bermuda,
      game: 'Free Fire',
      gameMode: 'Battle Royale · Classic',
      teamFormat: 'squad' as TeamFormat,
      map: 'Bermuda',
      maxSlots: 12,
      registeredCount: 0,
      registrationStart: '2026-12-10',
      registrationDeadline: '2026-12-28',
      matchDate: '2026-12-29',
      matchTime: '20:00 UTC',
      rules: [
        'All squad members must link their valid Free Fire UID prior to check-in.',
        'Emulators and third-party overlays are strictly prohibited.',
        'Room ID and password release 15 minutes before drop.',
        'Screenshots of end-of-match scoreboard must be uploaded within 20 minutes.',
      ],
      scoringConfig: DEFAULT_SCORING_CONFIG,
      rewardPoolPoints: 5000,
      status: 'registration_open' as TournamentStatus,
      featured: true,
      isDemo: true,
    },
    {
      id: 'demo_trn_purgatory_solo',
      name: 'Purgatory Lone Wolf Series (Demo)',
      description:
        'High-intensity solo elimination showcase in Purgatory. Pure aim and rotation discipline. Demonstration event.',
      bannerUrl: TOURNAMENT_BANNERS.Purgatory,
      game: 'Free Fire',
      gameMode: 'Battle Royale · Solo',
      teamFormat: 'solo' as TeamFormat,
      map: 'Purgatory',
      maxSlots: 48,
      registeredCount: 0,
      registrationStart: '2026-12-10',
      registrationDeadline: '2026-12-25',
      matchDate: '2026-12-26',
      matchTime: '18:30 UTC',
      rules: [
        'Solo format only; teaming results in immediate disqualification.',
        'Default weapon skins and standard room rules apply.',
      ],
      scoringConfig: DEFAULT_SCORING_CONFIG,
      rewardPoolPoints: 2500,
      status: 'registration_open' as TournamentStatus,
      featured: true,
      isDemo: true,
    },
    {
      id: 'demo_trn_kalahari_duo',
      name: 'Kalahari Syndicate Duo Showdown (Demo)',
      description:
        'Fast-paced Duo tactical clashes across Kalahari canyon compounds. Demonstration live event.',
      bannerUrl: TOURNAMENT_BANNERS.Kalahari,
      game: 'Free Fire',
      gameMode: 'Clash / Tactical Duo',
      teamFormat: 'duo' as TeamFormat,
      map: 'Kalahari',
      maxSlots: 24,
      registeredCount: 0,
      registrationStart: '2026-12-08',
      registrationDeadline: '2026-12-20',
      matchDate: '2026-12-21',
      matchTime: '19:00 UTC',
      rules: [
        'Both duo players must be on the same registered team.',
        'Tie-breakers are decided by total eliminations.',
      ],
      scoringConfig: DEFAULT_SCORING_CONFIG,
      rewardPoolPoints: 3000,
      status: 'live' as TournamentStatus,
      featured: false,
      isDemo: true,
    },
  ];

  for (const t of demoTournaments) {
    await setDoc(doc(db, 'tournaments', t.id), {
      ...t,
      entryType: 'free',
      createdBy: adminProfile.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const demoMatch: Omit<Match, 'createdAt' | 'updatedAt'> = {
    id: 'demo_match_bermuda_1',
    tournamentId: 'demo_trn_bermuda_squad',
    tournamentName: 'CLUTCHZONE Bermuda Vanguard Cup (Demo)',
    matchNumber: 1,
    roundName: 'Qualifier Lobby A',
    map: 'Bermuda',
    scheduledDate: '2026-12-29',
    scheduledTime: '20:00 UTC',
    roomReleaseAt: '19:45 UTC',
    roomPublished: false,
    status: 'scheduled',
    isDemo: true,
  };

  await setDoc(doc(db, 'matches', demoMatch.id), {
    ...demoMatch,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'matches', demoMatch.id, 'private', 'room'), {
    roomId: '8842901',
    roomPassword: 'CLUTCH99',
    releaseNotes: 'Demo lobby credentials — visible only to registered participants once published.',
    updatedBy: adminProfile.uid,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'announcements', 'demo_ann_season1'), {
    id: 'demo_ann_season1',
    title: 'CLUTCHZONE Community Season 1 Open (Demo)',
    body: 'Welcome to the CLUTCHZONE arena. Link your Free Fire IGN and UID, enter a tournament, and get instant Room ID & Password drops.',
    priority: 'high',
    authorId: adminProfile.uid,
    authorName: adminProfile.fullName,
    active: true,
    isDemo: true,
    createdAt: serverTimestamp(),
  });

  const demoLeaderboardRows = [
    {
      id: 'demo_lb_overall_1',
      scope: 'overall',
      subjectId: 'demo_squad_vortex',
      subjectName: '[VTX] Apex Vanguard (Demo)',
      totalKills: 42,
      placementPoints: 410,
      bonusPoints: 50,
      totalPoints: 880,
      matchesPlayed: 6,
      wins: 3,
      isDemo: true,
    },
    {
      id: 'demo_lb_overall_2',
      scope: 'overall',
      subjectId: 'demo_squad_kestrel',
      subjectName: '[KST] Kestrel Tactical (Demo)',
      totalKills: 35,
      placementPoints: 340,
      bonusPoints: 25,
      totalPoints: 715,
      matchesPlayed: 6,
      wins: 2,
      isDemo: true,
    },
    {
      id: 'demo_lb_overall_3',
      scope: 'overall',
      subjectId: 'demo_solo_phantom',
      subjectName: 'Phantom_FF (Demo)',
      totalKills: 29,
      placementPoints: 290,
      bonusPoints: 25,
      totalPoints: 605,
      matchesPlayed: 5,
      wins: 1,
      isDemo: true,
    },
  ];

  for (const row of demoLeaderboardRows) {
    await setDoc(doc(db, 'leaderboard', row.id), {
      ...row,
      updatedAt: serverTimestamp(),
    });
  }
}
