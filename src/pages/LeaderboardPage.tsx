import React, { useEffect, useState } from 'react';
import { RefreshCw, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  listLeaderboard,
  recalculateLeaderboardsFromVerifiedResults,
} from '../services/leaderboardService';
import { listTournaments } from '../services/tournamentService';
import { LeaderboardEntry, LeaderboardScope, Tournament } from '../types';
import { getErrorMessage } from '../utils/format';
import { DEFAULT_AVATAR_URL, resolveAssetUrl } from '../assets/media';
import { EmptyState, SkeletonRows } from '../components/common/UIPrimitives';

export const LeaderboardPage: React.FC = () => {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [scope, setScope] = useState<LeaderboardScope>('overall');
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState('');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);

  useEffect(() => {
    listTournaments(40)
      .then((list) => {
        setTournaments(list);
        if (list.length > 0) setSelectedTournamentId(list[0].id);
      })
      .catch((err) => {
        showToast(getErrorMessage(err, 'Failed to load tournaments.'), 'error');
      });
  }, []);

  const loadBoard = async () => {
    if (scope === 'tournament' && !selectedTournamentId) {
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await listLeaderboard(
        scope,
        scope === 'tournament' ? selectedTournamentId : undefined
      );
      setEntries(data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load leaderboard.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBoard();
  }, [scope, selectedTournamentId]);

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      const updated = await recalculateLeaderboardsFromVerifiedResults();
      showToast(`Leaderboard recalculated (${updated} entries synced).`, 'success');
      await loadBoard();
    } catch (err) {
      showToast(getErrorMessage(err, 'Recalculation failed.'), 'error');
    } finally {
      setRecalculating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="cz-hero-navy relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <div>
          <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#7DD3FC]">
            Top Ranked Players &amp; Squads
          </p>
          <h2 className="font-display text-3xl font-extrabold text-white mt-0.5">
            Competitive Leaderboards
          </h2>
          <p className="text-xs text-sky-100/85 mt-1">
            Rankings update deterministically from verified &amp; published match scorecards
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={recalculating}
            onClick={handleRecalculate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/14 border border-white/28 backdrop-blur-sm text-xs font-bold text-white hover:bg-white/22 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#7DD3FC] ${recalculating ? 'animate-spin' : ''}`} />
            {recalculating ? 'Recalculating...' : 'Recalculate from Results'}
          </button>
        )}
      </div>

      {/* Scope Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="cz-glass flex items-center gap-1 p-1 rounded-xl">
          {(
            [
              { id: 'overall', label: 'Overall' },
              { id: 'tournament', label: 'Tournament' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                scope === tab.id
                  ? 'cz-grad-brand text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F1D35]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {scope === 'tournament' && tournaments.length > 0 && (
          <select
            value={selectedTournamentId}
            onChange={(e) => setSelectedTournamentId(e.target.value)}
            className="bg-white border border-[#CFE2F7] rounded-lg px-3.5 py-2 text-xs text-[#102A43]"
          >
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <SkeletonRows rows={6} />
      ) : entries.length === 0 ? (
        <EmptyState
          title="No Rankings Published Yet"
          description="Standings appear automatically once tournament matches are verified and published."
        />
      ) : (
        <div className="cz-glass relative rounded-2xl overflow-x-auto shadow-sm">
          <div className="h-1 w-full cz-rainbow-bar" />
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-[#4A607A] bg-[#F0F9FF]/70 border-b border-[#DCE9F8]">
              <tr>
                <th className="py-3.5 px-4">Rank</th>
                <th className="py-3.5 px-4">Player / Team</th>
                <th className="py-3.5 px-4 text-right">Matches</th>
                <th className="py-3.5 px-4 text-right">Wins</th>
                <th className="py-3.5 px-4 text-right">Kills</th>
                <th className="py-3.5 px-4 text-right">Placement Pts</th>
                <th className="py-3.5 px-4 text-right">Total Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF2FA]">
              {entries.map((row, idx) => (
                <tr key={row.id} className="hover:bg-[#F0F7FF]/50 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold tabular-nums">
                    {idx === 0 ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-800 font-extrabold text-xs">
                        <Trophy className="w-3.5 h-3.5" /> #1
                      </span>
                    ) : idx === 1 ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-sky-100 border border-sky-200 text-[#0F1D35] font-bold text-xs">
                        #2
                      </span>
                    ) : idx === 2 ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-indigo-100 border border-indigo-200 text-[#3730A3] font-bold text-xs">
                        #3
                      </span>
                    ) : (
                      <span className="text-[#64748B]">#{idx + 1}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={resolveAssetUrl(row.avatarUrl, DEFAULT_AVATAR_URL)}
                        alt={row.subjectName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-lg object-cover border border-[#CFE2F7] shrink-0"
                      />
                      <div>
                        <p className="font-semibold text-[#102A43]">{row.subjectName}</p>
                        {row.isDemo && (
                          <span className="text-[11px] font-mono text-amber-800">Demo Entry</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {row.matchesPlayed}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">{row.wins}</td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {row.totalKills}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    {row.placementPoints}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-[#168BFF] tabular-nums">
                    {row.totalPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
