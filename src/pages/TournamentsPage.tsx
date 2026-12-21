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
import { EmptyState, SkeletonCards } from '../components/common/UIPrimitives';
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
    <div className="space-y-6">
      <div className="cz-hero-navy relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <div>
          <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#7DD3FC]">
            Live &amp; Upcoming Events
          </p>
          <h2 className="font-display text-3xl font-bold text-white mt-0.5">
            Community Tournaments
          </h2>
          <p className="text-xs text-sky-100/85 mt-1">
            Free &amp; Rupee entry community events · Instant atomic slot reservation
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#4F46E5] absolute left-3.5 top-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or map..."
            className="w-full bg-white/95 border border-white/40 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-[#0F1D35] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
          />
        </div>
      </div>

      {/* 3 Primary Status Tabs: Ongoing · Upcoming · Results */}
      <div
        role="tablist"
        aria-label="Tournament status"
        className="cz-hero-navy rounded-2xl p-1.5 grid grid-cols-3 gap-1.5 shadow-[0_12px_28px_-14px_rgba(15,29,53,0.45)]"
      >
        {TOURNAMENT_STATUS_TABS.map((tab) => {
          const isActive = statusTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setStatusTab(tab.id)}
              className={`relative py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                isActive
                  ? 'cz-grad-brand text-white shadow-[0_8px_18px_-6px_rgba(79,70,229,0.75)]'
                  : 'text-sky-100/80 hover:text-white hover:bg-white/10'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md ${
                  isActive ? 'bg-white/20 text-white' : 'bg-white/10 text-sky-200/85'
                }`}
              >
                {tabCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter Bars */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="cz-glass flex items-center gap-1 p-1 rounded-xl">
          {(['all', 'solo', 'duo', 'squad'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormatFilter(fmt)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                formatFilter === fmt
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F1D35]'
              }`}
            >
              {fmt === 'all' ? 'All Formats' : fmt.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="cz-glass flex items-center gap-1 p-1 rounded-xl overflow-x-auto">
          {TOURNAMENT_MODE_OPTIONS.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setModeFilter(mode.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                modeFilter === mode.id
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#0F1D35]'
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
