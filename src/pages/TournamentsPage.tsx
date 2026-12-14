import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listTournaments, listUserRegistrations } from '../services/tournamentService';
import { TeamFormat, Tournament } from '../types';
import {
  TOURNAMENT_MODE_OPTIONS,
  TournamentModeFilter,
  getErrorMessage,
  matchesTournamentMode,
} from '../utils/format';
import { EmptyState, SkeletonCards } from '../components/common/UIPrimitives';
import { TournamentCard } from '../components/tournament/TournamentCard';

export const TournamentsPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | TeamFormat>('all');
  const [modeFilter, setModeFilter] = useState<TournamentModeFilter>('all');

  useEffect(() => {
    let active = true;
    setLoading(true);
    listTournaments(80)
      .then(async (list) => {
        if (!active) return;
        setTournaments(list);
        if (firebaseUser) {
          const regs = await listUserRegistrations(firebaseUser.uid);
          if (active) {
            setRegisteredIds(
              new Set(
                regs
                  .filter((r) => r.status !== 'cancelled')
                  .map((r) => r.tournamentId)
              )
            );
          }
        }
      })
      .catch((err) => {
        if (active) {
          showToast(getErrorMessage(err, 'Failed to load tournaments.'), 'error');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const filtered = tournaments.filter((t) => {
    if (formatFilter !== 'all' && t.teamFormat !== formatFilter) return false;
    if (!matchesTournamentMode(t, modeFilter)) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        t.name.toLowerCase().includes(q) ||
        t.map.toLowerCase().includes(q) ||
        t.gameMode.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
            Community Tournaments
          </h2>
          <p className="text-xs text-[#8E95A5] mt-1">
            Free &amp; Rupee entry community events · Instant atomic slot reservation
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#8E95A5] absolute left-3.5 top-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or map..."
            className="w-full bg-[#13151A] border border-white/10 rounded-lg pl-10 pr-3.5 py-2.5 text-sm text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
          />
        </div>
      </div>

      {/* Filter Bars */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#13151A] border border-white/8 rounded-lg">
          {(['all', 'solo', 'duo', 'squad'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormatFilter(fmt)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                formatFilter === fmt
                  ? 'bg-[#A3FF12] text-[#0B0C0E]'
                  : 'text-[#8E95A5] hover:text-white'
              }`}
            >
              {fmt === 'all' ? 'All Formats' : fmt.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#13151A] border border-white/8 rounded-lg overflow-x-auto">
          {TOURNAMENT_MODE_OPTIONS.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setModeFilter(mode.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                modeFilter === mode.id
                  ? 'bg-[#A3FF12] text-[#0B0C0E]'
                  : 'text-[#8E95A5] hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <SkeletonCards count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Matching Tournaments"
          description="Try clearing your search or switching format/status filters."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((t) => (
            <TournamentCard
              key={t.id}
              tournament={t}
              isRegistered={registeredIds.has(t.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
};
