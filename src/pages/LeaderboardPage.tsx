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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
            Competitive Leaderboards
          </h2>
          <p className="text-xs text-[#8E95A5] mt-1">
            Rankings update deterministically from verified & published match scorecards
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={recalculating}
            onClick={handleRecalculate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#A3FF12] ${recalculating ? 'animate-spin' : ''}`} />
            {recalculating ? 'Recalculating...' : 'Recalculate from Results'}
          </button>
        )}
      </div>

      {/* Scope Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-[#13151A] border border-white/8 rounded-lg">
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
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                scope === tab.id
                  ? 'bg-[#A3FF12] text-[#0B0C0E]'
                  : 'text-[#8E95A5] hover:text-white'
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
            className="bg-[#13151A] border border-white/10 rounded-lg px-3.5 py-2 text-xs text-[#F5F7FA]"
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
        <div className="bg-[#13151A] border border-white/8 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-[#8E95A5] border-b border-white/8">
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
            <tbody className="divide-y divide-white/6">
              {entries.map((row, idx) => (
                <tr key={row.id} className="hover:bg-[#1A1D24]/50 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold tabular-nums">
                    {idx === 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-[#A3FF12]">
                        <Trophy className="w-4 h-4" /> #1
                      </span>
                    ) : (
                      <span className="text-[#8E95A5]">#{idx + 1}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={resolveAssetUrl(row.avatarUrl, DEFAULT_AVATAR_URL)}
                        alt={row.subjectName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-lg object-cover border border-white/10 shrink-0"
                      />
                      <div>
                        <p className="font-semibold text-[#F5F7FA]">{row.subjectName}</p>
                        {row.isDemo && (
                          <span className="text-[11px] font-mono text-amber-300">Demo Entry</span>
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
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-[#A3FF12] tabular-nums">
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
