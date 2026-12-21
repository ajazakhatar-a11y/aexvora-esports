import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, PlusCircle, Search, Coins, Swords } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listAnnouncements } from '../services/adminService';
import {
  listTournaments,
  listUserRegistrations,
  seedDemonstrationArena,
} from '../services/tournamentService';
import { Announcement, TeamFormat, Tournament } from '../types';
import {
  TOURNAMENT_MODE_OPTIONS,
  TOURNAMENT_STATUS_TABS,
  TournamentModeFilter,
  TournamentStatusTab,
  formatRupees,
  getErrorMessage,
  matchesTournamentMode,
  matchesTournamentStatusTab,
} from '../utils/format';
import { EmptyState, SkeletonCards, StatusLabel } from '../components/common/UIPrimitives';
import { HomeBannerCarousel } from '../components/home/HomeBannerCarousel';
import { TournamentCard } from '../components/tournament/TournamentCard';

export const HomeDashboard: React.FC = () => {
  const { firebaseUser, profile, wallet, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(new Set());
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<TournamentStatusTab>('upcoming');
  const [formatFilter, setFormatFilter] = useState<'all' | TeamFormat>('all');
  const [modeFilter, setModeFilter] = useState<TournamentModeFilter>('all');

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [trns, anns] = await Promise.all([
        listTournaments(80),
        listAnnouncements(true),
      ]);
      setTournaments(trns);
      setAnnouncements(anns.slice(0, 2));

      if (firebaseUser) {
        const regs = await listUserRegistrations(firebaseUser.uid);
        setRegisteredIds(
          new Set(
            regs
              .filter((r) => r.status !== 'cancelled')
              .map((r) => r.tournamentId)
          )
        );
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load tournaments.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [firebaseUser?.uid]);

  const handleSeedDemo = async () => {
    if (!profile || !isAdmin) return;
    setSeeding(true);
    try {
      await seedDemonstrationArena(profile);
      showToast('Demo tournaments seeded.', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to seed demo data.'), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const tabCounts: Record<TournamentStatusTab, number> = {
    ongoing: tournaments.filter((t) => matchesTournamentStatusTab(t, 'ongoing')).length,
    upcoming: tournaments.filter((t) => matchesTournamentStatusTab(t, 'upcoming')).length,
    results: tournaments.filter((t) => matchesTournamentStatusTab(t, 'results')).length,
  };

  const filteredTournaments = tournaments.filter((t) => {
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
      {/* Admin-Controlled Home Banners Carousel */}
      <HomeBannerCarousel isAdmin={isAdmin} />

      {/* Unified Navy-Sapphire-Violet Player Summary Strip */}
      <section className="cz-hero-navy rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <div className="space-y-1 relative z-10">
          <p className="text-[11px] font-mono font-bold tracking-widest cz-text-gradient-hero">
            COMPETE · DOMINATE · CONQUER
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
            {profile ? `Hey, ${profile.username}` : 'CLUTCHZONE'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 relative z-10">
          <Link
            to="/wallet"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/14 border border-[#38BDF8]/35 text-white text-xs font-mono font-bold hover:bg-white/20 transition-all backdrop-blur-sm"
          >
            <Coins className="w-3.5 h-3.5 text-[#7DD3FC]" />
            <span>{formatRupees(wallet?.availablePoints ?? 0)}</span>
          </Link>
          <Link
            to="/matches"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl cz-grad-brand text-white text-xs font-bold shadow-[0_8px_18px_-6px_rgba(79,70,229,0.65)] hover:opacity-95 transition-all"
          >
            <Swords className="w-3.5 h-3.5 text-white" />
            <span>Joined: {registeredIds.size}</span>
          </Link>
          {!firebaseUser && (
            <Link
              to="/auth"
              className="inline-flex items-center px-4 py-2 rounded-xl cz-grad-brand text-white font-bold text-xs shadow-[0_8px_18px_-6px_rgba(79,70,229,0.6)] hover:opacity-95 transition-all"
            >
              Sign In
            </Link>
          )}
          {isAdmin && tournaments.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/14 border border-white/28 text-white font-semibold text-xs hover:bg-white/22 cursor-pointer backdrop-blur-sm"
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#7DD3FC]" />
              {seeding ? 'Seeding...' : 'Seed Demo'}
            </button>
          )}
        </div>
      </section>

      {/* Notice Strip (only shown if announcements exist) */}
      {announcements.length > 0 && (
        <section className="bg-gradient-to-r from-[#EEF4FF]/95 via-[#F0F2FF]/95 to-[#F3EEFF]/95 backdrop-blur-md border border-[#4F46E5]/20 rounded-2xl px-4 py-3 space-y-2 shadow-[0_8px_22px_-12px_rgba(37,99,235,0.2)]">
          {announcements.map((ann) => (
            <div key={ann.id} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#2563EB] to-[#7C3AED] flex items-center justify-center shrink-0">
                  <Megaphone className="w-3.5 h-3.5 text-white" />
                </div>
                <span className="font-bold text-[#0F1D35] truncate">{ann.title}</span>
                <span className="text-[#475569] truncate hidden sm:inline">— {ann.body}</span>
              </div>
              <StatusLabel status={ann.priority === 'high' ? 'live' : 'active'} />
            </div>
          ))}
        </section>
      )}

      {/* All Tournaments */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="font-display text-2xl sm:text-3xl font-bold cz-text-gradient-brand">
              All Tournaments
            </h3>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#4F46E5] absolute left-3.5 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or map..."
              className="w-full cz-glass rounded-xl pl-10 pr-3.5 py-2 text-sm text-[#0F1D35] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/35"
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

        {/* Unified Smooth Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 cz-glass rounded-xl">
            {(['all', 'solo', 'duo', 'squad'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  formatFilter === fmt
                    ? 'bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F1D35]'
                }`}
              >
                {fmt === 'all' ? 'All' : fmt.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 cz-glass rounded-xl overflow-x-auto max-w-full">
            {TOURNAMENT_MODE_OPTIONS.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setModeFilter(mode.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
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
        ) : filteredTournaments.length === 0 ? (
          <EmptyState
            title={
              statusTab === 'ongoing'
                ? 'No Ongoing Tournaments'
                : statusTab === 'results'
                  ? 'No Results Published Yet'
                  : 'No Upcoming Tournaments'
            }
            description={
              tournaments.length === 0 && isAdmin
                ? 'Create a tournament in Admin or click Seed Demo above.'
                : statusTab === 'ongoing'
                  ? 'Live tournaments will show up here when matches start.'
                  : statusTab === 'results'
                    ? 'Completed tournaments and final results appear here.'
                    : 'Try adjusting your search or filter.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredTournaments.map((t) => (
              <TournamentCard
                key={t.id}
                tournament={t}
                isRegistered={registeredIds.has(t.id)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
