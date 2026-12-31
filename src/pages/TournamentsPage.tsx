import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listTournaments, listUserRegistrations } from '../services/tournamentService';
import { TeamFormat, Tournament } from '../types';
import {
  TOURNAMENT_MODE_OPTIONS,
  TOURNAMENT_STATUS_TABS,
  TournamentModeFilter,
  TournamentStatusTab,
  getErrorMessage,
  matchesTournamentMode,
  matchesTournamentStatusTab,
} from '../utils/format';
import { EmptyState, SkeletonCards, SmoothSegmentedBar } from '../components/common/UIPrimitives';
import { TournamentCard } from '../components/tournament/TournamentCard';

export const TournamentsPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<TournamentStatusTab>('upcoming');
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

  const tabCounts: Record<TournamentStatusTab, number> = {
    ongoing: tournaments.filter((t) => matchesTournamentStatusTab(t, 'ongoing')).length,
    upcoming: tournaments.filter((t) => matchesTournamentStatusTab(t, 'upcoming')).length,
    results: tournaments.filter((t) => matchesTournamentStatusTab(t, 'results')).length,
  };

  const filtered = tournaments.filter((t) => {
    if (!matchesTournamentStatusTab(t, statusTab)) return false;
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
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Tournaments
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Free &amp; Rupee entry community events
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tournament or map..."
            className="w-full min-h-[42px] bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
          />
        </div>
      </div>

      {/* Smooth Gliding Status Bar: Ongoing · Upcoming · Results */}
      <SmoothSegmentedBar
        ariaLabel="Tournament status"
        value={statusTab}
        onChange={setStatusTab}
        options={TOURNAMENT_STATUS_TABS.map((tab) => ({
          id: tab.id,
          label: tab.label,
          count: tabCounts[tab.id],
        }))}
      />

      {/* Filter Bars */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="bg-white border border-slate-200/90 flex items-center gap-1 p-1 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {(['all', 'solo', 'duo', 'squad'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormatFilter(fmt)}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-medium tracking-[-0.01em] transition-all duration-200 whitespace-nowrap cursor-pointer active:scale-[0.97] ${
                formatFilter === fmt
                  ? 'bg-[#2563EB] text-white font-semibold shadow-[0_2px_8px_-2px_rgba(37,99,235,0.45)]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {fmt === 'all' ? 'All' : fmt.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="no-scrollbar bg-white border border-slate-200/90 flex items-center gap-1 p-1 rounded-xl overflow-x-auto max-w-full shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          {TOURNAMENT_MODE_OPTIONS.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setModeFilter(mode.id)}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                modeFilter === mode.id
                  ? 'bg-[#2563EB] text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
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
          title={
            statusTab === 'ongoing'
              ? 'No Ongoing Tournaments'
              : statusTab === 'results'
                ? 'No Results Published Yet'
                : 'No Upcoming Tournaments'
          }
          description={
            statusTab === 'ongoing'
              ? 'Live matches will appear here once an admin starts a tournament.'
              : statusTab === 'results'
                ? 'Completed tournaments and final results will appear here.'
                : 'Try clearing your search or switching format/mode filters.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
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
