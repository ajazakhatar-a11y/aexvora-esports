import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase/config';
import { LeaderboardEntry, LeaderboardScope, MatchResult } from '../types';

export async function listLeaderboard(
  scope: LeaderboardScope,
  tournamentId?: string
): Promise<LeaderboardEntry[]> {
  if (scope === 'tournament' && !tournamentId) {
    return [];
  }
  try {
    const q = query(collection(db, 'leaderboard'), where('scope', '==', scope), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as LeaderboardEntry)
      .filter((entry) => scope !== 'tournament' || entry.tournamentId === tournamentId)
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        return b.totalKills - a.totalKills;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboard');
  }
}

/**
 * Deterministic recalculation from all verified/published match results.
 * Prevents duplicate score calculations by recomputing totals from source results.
 */
export async function recalculateLeaderboardsFromVerifiedResults(): Promise<number> {
  try {
    const q = query(
      collection(db, 'results'),
      where('status', 'in', ['verified', 'published']),
      limit(500)
    );
    const snap = await getDocs(q);
    const results = snap.docs.map((d) => d.data() as MatchResult);

    interface Agg {
      subjectId: string;
      subjectName: string;
      tournamentId: string;
      totalKills: number;
      placementPoints: number;
      bonusPoints: number;
      totalPoints: number;
      matchesPlayed: number;
      wins: number;
    }

    const overallMap = new Map<string, Agg>();
    const tournamentMap = new Map<string, Agg>();

    for (const r of results) {
      // Overall aggregation
      const curOverall = overallMap.get(r.participantId) || {
        subjectId: r.participantId,
        subjectName: r.participantName,
        tournamentId: '',
        totalKills: 0,
        placementPoints: 0,
        bonusPoints: 0,
        totalPoints: 0,
        matchesPlayed: 0,
        wins: 0,
      };
      curOverall.totalKills += r.kills;
      curOverall.placementPoints += r.placementPoints;
      curOverall.bonusPoints += r.bonusPoints;
      curOverall.totalPoints += r.totalPoints;
      curOverall.matchesPlayed += 1;
      if (r.placement === 1) curOverall.wins += 1;
      overallMap.set(r.participantId, curOverall);

      // Tournament aggregation
      const tKey = `${r.tournamentId}_${r.participantId}`;
      const curTrn = tournamentMap.get(tKey) || {
        subjectId: r.participantId,
        subjectName: r.participantName,
        tournamentId: r.tournamentId,
        totalKills: 0,
        placementPoints: 0,
        bonusPoints: 0,
        totalPoints: 0,
        matchesPlayed: 0,
        wins: 0,
      };
      curTrn.totalKills += r.kills;
      curTrn.placementPoints += r.placementPoints;
      curTrn.bonusPoints += r.bonusPoints;
      curTrn.totalPoints += r.totalPoints;
      curTrn.matchesPlayed += 1;
      if (r.placement === 1) curTrn.wins += 1;
      tournamentMap.set(tKey, curTrn);
    }

    let batch = writeBatch(db);
    let opsInBatch = 0;
    let updatedCount = 0;

    const enqueueSet = async (id: string, data: Record<string, unknown>) => {
      batch.set(doc(db, 'leaderboard', id), data);
      opsInBatch += 1;
      updatedCount += 1;
      if (opsInBatch >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        opsInBatch = 0;
      }
    };

    const toSafeInt = (n: number) =>
      Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;

    for (const [subjectId, agg] of overallMap.entries()) {
      const baseFields = {
        subjectId: agg.subjectId,
        subjectName: (agg.subjectName || 'Player').slice(0, 80),
        totalKills: toSafeInt(agg.totalKills),
        placementPoints: toSafeInt(agg.placementPoints),
        bonusPoints: toSafeInt(agg.bonusPoints),
        totalPoints: toSafeInt(agg.totalPoints),
        matchesPlayed: toSafeInt(agg.matchesPlayed),
        wins: toSafeInt(agg.wins),
        isDemo: false,
        updatedAt: serverTimestamp(),
      };

      const safeId = `overall_${subjectId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      await enqueueSet(safeId, {
        id: safeId,
        scope: 'overall',
        tournamentId: null,
        periodKey: 'all_time',
        ...baseFields,
      });

      const weekId = `weekly_${subjectId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      await enqueueSet(weekId, {
        id: weekId,
        scope: 'weekly',
        tournamentId: null,
        periodKey: 'current_week',
        ...baseFields,
      });

      const monthId = `monthly_${subjectId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      await enqueueSet(monthId, {
        id: monthId,
        scope: 'monthly',
        tournamentId: null,
        periodKey: 'current_month',
        ...baseFields,
      });
    }

    for (const [key, agg] of tournamentMap.entries()) {
      const safeId = `trn_${key}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      await enqueueSet(safeId, {
        id: safeId,
        scope: 'tournament',
        tournamentId: agg.tournamentId,
        periodKey: 'tournament',
        subjectId: agg.subjectId,
        subjectName: (agg.subjectName || 'Player').slice(0, 80),
        totalKills: toSafeInt(agg.totalKills),
        placementPoints: toSafeInt(agg.placementPoints),
        bonusPoints: toSafeInt(agg.bonusPoints),
        totalPoints: toSafeInt(agg.totalPoints),
        matchesPlayed: toSafeInt(agg.matchesPlayed),
        wins: toSafeInt(agg.wins),
        isDemo: false,
        updatedAt: serverTimestamp(),
      });
    }

    if (opsInBatch > 0) {
      await batch.commit();
    }
    return updatedCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'leaderboard');
  }
}

export async function syncPlayerStatsFromResult(
  uid: string,
  kills: number,
  totalPoints: number,
  won: boolean
): Promise<void> {
  // Best-effort aggregate helper using existing user stats
  try {
    const q = query(
      collection(db, 'results'),
      where('submittedBy', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const rows = snap.docs
      .map((d) => d.data() as MatchResult)
      .filter((r) => r.status === 'verified' || r.status === 'published');
    const totalKills = rows.length > 0 ? rows.reduce((s, r) => s + r.kills, 0) : kills;
    const sumPoints = rows.length > 0 ? rows.reduce((s, r) => s + r.totalPoints, 0) : totalPoints;
    const totalWins = rows.length > 0 ? rows.filter((r) => r.placement === 1).length : won ? 1 : 0;
    const uniqueTournaments = new Set(rows.map((r) => r.tournamentId)).size;

    await setDoc(
      doc(db, 'users', uid),
      {
        stats: {
          totalTournaments: uniqueTournaments,
          totalMatches: rows.length,
          totalKills,
          totalWins,
          totalPoints: sumPoints,
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-fatal if user doc was not a single player ID
  }
}
