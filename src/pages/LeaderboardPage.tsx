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
import { EmptyState, SkeletonRows, SmoothSegmentedBar } from '../components/common/UIPrimitives';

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Leaderboards
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Rankings update from verified match scorecards
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={recalculating}
            onClick={handleRecalculate}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#0B1730] border border-[#38BDF8]/30 hover:border-[#38BDF8]/60 text-xs font-semibold text-[#7DD3FC] hover:text-white cursor-pointer shrink-0 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#38BDF8] ${recalculating ? 'animate-spin' : ''}`} />
            {recalculating ? 'Recalculating...' : 'Recalculate'}
          </button>
        )}
      </div>

      {/* Scope Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar overflow-x-auto max-w-full">
          <SmoothSegmentedBar
            ariaLabel="Leaderboard scope"
            fullWidth={false}
            value={scope}
            onChange={setScope}
            options={[
              { id: 'overall', label: 'Overall' },
              { id: 'tournament', label: 'Tournament' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
            ]}
          />
        </div>

        {scope === 'tournament' && tournaments.length > 0 && (
          <select
            value={selectedTournamentId}
            onChange={(e) => setSelectedTournamentId(e.target.value)}
            className="cz-glow-input rounded-lg px-3.5 py-2 min-h-[40px] text-xs font-medium"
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
        <div className="relative cz-glow-card rounded-2xl overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs font-semibold text-slate-400 bg-[#070E1F]/90 border-b border-[#38BDF8]/16">
                <tr>
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Player / Team</th>
                  <th className="py-3 px-4 text-right">Matches</th>
                  <th className="py-3 px-4 text-right">Wins</th>
                  <th className="py-3 px-4 text-right">Kills</th>
                  <th className="py-3 px-4 text-right">Placement</th>
                  <th className="py-3 px-4 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#38BDF8]/12">
                {entries.map((row, idx) => (
                  <tr
                    key={row.id}
                    className={`transition-colors hover:bg-[#0D1F3F]/60 ${
                      idx === 0 ? 'bg-gradient-to-r from-[#0369A1]/22 via-[#0F1A30]/40 to-[#7F1D1D]/16' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4 font-mono font-semibold tabular-nums whitespace-nowrap">
                      {idx === 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                          <Trophy className="w-3.5 h-3.5" /> #1
                        </span>
                      ) : idx === 1 ? (
                        <span className="text-[#7DD3FC] font-bold">#2</span>
                      ) : idx === 2 ? (
                        <span className="text-[#FCA5A5] font-bold">#3</span>
                      ) : (
                        <span className="text-slate-400">#{idx + 1}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={resolveAssetUrl(row.avatarUrl, DEFAULT_AVATAR_URL)}
                          alt={row.subjectName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover border border-[#38BDF8]/30 shrink-0"
                        />
                        <div>
                          <p className="font-semibold text-white">{row.subjectName}</p>
                          {row.isDemo && (
                            <span className="text-[11px] font-mono text-slate-400">Demo Entry</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-200 tabular-nums">
                      {row.matchesPlayed}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-200 tabular-nums">{row.wins}</td>
                    <td className="py-3.5 px-4 text-right font-mono text-[#F87171] tabular-nums">
                      {row.totalKills}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-200 tabular-nums">
                      {row.placementPoints}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-[#7DD3FC] tabular-nums">
                      {row.totalPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
