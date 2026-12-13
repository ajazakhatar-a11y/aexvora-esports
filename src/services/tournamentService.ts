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
  query,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase/config';
import {
  Match,
  Registration,
  ScoringConfig,
  Team,
  TeamFormat,
  Tournament,
  TournamentStatus,
  UserProfile,
} from '../types';

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  killPoints: 10,
  bonusPoints: 25,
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

export const TOURNAMENT_BANNERS: Record<string, string> = {
  Bermuda: '/src/assets/images/banner_bermuda_clash_1797130821144.jpg',
  Purgatory: '/src/assets/images/banner_purgatory_cup_1797130823719.jpg',
  Kalahari: '/src/assets/images/banner_kalahari_showdown_1797130823041.jpg',
  Arena: '/src/assets/images/hero_esports_arena_1797130820939.jpg',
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
    maxSlots: number;
    registrationStart: string;
    registrationDeadline: string;
    matchDate: string;
    matchTime: string;
    rules: string[];
    scoringConfig: ScoringConfig;
    rewardPoolPoints: number;
    status: TournamentStatus;
    featured: boolean;
    isDemo?: boolean;
  }
): Promise<string> {
  const id = `trn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const bannerUrl =
    input.bannerUrl || TOURNAMENT_BANNERS[input.map] || TOURNAMENT_BANNERS.Arena;

  try {
    await setDoc(doc(db, 'tournaments', id), {
      id,
      name: input.name.trim().slice(0, 120),
      description: input.description.trim().slice(0, 2000),
      bannerUrl,
      game: input.game.trim().slice(0, 40),
      gameMode: input.gameMode.trim().slice(0, 60),
      teamFormat: input.teamFormat,
      map: input.map.trim().slice(0, 40),
      entryType: 'free',
      maxSlots: Math.max(2, Math.min(200, Math.floor(input.maxSlots))),
      registeredCount: 0,
      registrationStart: input.registrationStart,
      registrationDeadline: input.registrationDeadline,
      matchDate: input.matchDate,
      matchTime: input.matchTime,
      rules: input.rules.slice(0, 30),
      scoringConfig: input.scoringConfig,
      rewardPoolPoints: Math.max(0, Math.floor(input.rewardPoolPoints || 0)),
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
      | 'maxSlots'
      | 'registrationStart'
      | 'registrationDeadline'
      | 'matchDate'
      | 'matchTime'
      | 'rules'
      | 'scoringConfig'
      | 'rewardPoolPoints'
      | 'status'
      | 'featured'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tournaments/${tournamentId}`);
  }
}

export async function deleteTournament(tournamentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `tournaments/${tournamentId}`);
  }
}

export async function joinTournamentAtomic(params: {
  tournamentId: string;
  user: UserProfile;
  team?: Team | null;
}): Promise<Registration> {
  const { tournamentId, user, team } = params;

  const tRef = doc(db, 'tournaments', tournamentId);
  const registrationId =
    team ? `${tournamentId}_${team.id}` : `${tournamentId}_${user.uid}`;
  const regRef = doc(db, 'registrations', registrationId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const tSnap = await tx.get(tRef);
      if (!tSnap.exists()) {
        throw new Error('Tournament does not exist.');
      }
      const tournament = tSnap.data() as Tournament;

      if (tournament.status !== 'registration_open') {
        throw new Error(`Registration is currently closed (status: ${tournament.status}).`);
      }
      if (tournament.registeredCount >= tournament.maxSlots) {
        throw new Error('Tournament is already full.');
      }

      // Validate team format & size
      let memberIds: string[] = [user.uid];
      let participantName = user.freeFireIgn?.trim() || user.username;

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
        const requiredSize = tournament.teamFormat === 'duo' ? 2 : 4;
        if (team.memberIds.length !== requiredSize) {
          throw new Error(
            `${tournament.teamFormat.toUpperCase()} registration requires exactly ${requiredSize} team members (currently ${team.memberIds.length}).`
          );
        }
        memberIds = team.memberIds;
        participantName = `[${team.tag}] ${team.name}`;
      }

      // Check existing registration & duplicate member participation locks
      const existingReg = await tx.get(regRef);
      if (existingReg.exists()) {
        throw new Error('Already registered for this tournament.');
      }

      for (const memberUid of memberIds) {
        const lockRef = doc(db, 'tournamentParticipants', `${tournamentId}_${memberUid}`);
        const lockSnap = await tx.get(lockRef);
        if (lockSnap.exists()) {
          throw new Error('One or more participants are already registered in this tournament.');
        }
      }

      const nextCount = tournament.registeredCount + 1;
      const nextStatus: TournamentStatus =
        nextCount >= tournament.maxSlots ? 'full' : 'registration_open';

      const regDoc: Record<string, unknown> = {
        id: registrationId,
        tournamentId,
        tournamentName: tournament.name,
        teamFormat: tournament.teamFormat,
        userId: user.uid,
        leaderId: user.uid,
        teamId: team ? team.id : null,
        participantName: participantName.slice(0, 80),
        memberIds,
        slotNumber: nextCount,
        status: 'confirmed',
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

      return regDoc as unknown as Registration;
    });

    // Dispatch registration confirmation notifications (best-effort)
    const notifId = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        userId: user.uid,
        type: 'registration',
        title: 'Registration Confirmed',
        message: `Slot #${result.slotNumber} secured for ${result.tournamentName}.`,
        link: `/tournaments/${tournamentId}`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Notification rule may restrict non-admin types; keep registration atomic
    }

    return result;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `registrations/${registrationId}`);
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

/**
 * Explicit Admin-triggered Demonstration Data Seeder.
 * Clearly labels all generated records with `isDemo: true`.
 */
export async function seedDemonstrationArena(adminProfile: UserProfile): Promise<void> {
  const demoTournaments = [
    {
      id: 'demo_trn_bermuda_squad',
      name: 'AEXVORA Bermuda Vanguard Cup (Demo)',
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
    tournamentName: 'AEXVORA Bermuda Vanguard Cup (Demo)',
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
    roomPassword: 'AEXVORA99',
    releaseNotes: 'Demo lobby credentials — visible only to registered participants once published.',
    updatedBy: adminProfile.uid,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'announcements', 'demo_ann_season1'), {
    id: 'demo_ann_season1',
    title: 'AEXVORA Community Season 1 Open (Demo)',
    body: 'Welcome to the AEXVORA ESPORTS demonstration arena. Link your Free Fire IGN and UID in your Profile, form a Squad or Duo, and enter free community tournaments.',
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
