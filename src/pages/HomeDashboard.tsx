import React, { useEffect, useState } from 'react';
import { Megaphone, PlusCircle, Search } from 'lucide-react';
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
  getErrorMessage,
  matchesTournamentMode,
  matchesTournamentStatusTab,
} from '../utils/format';
import { EmptyState, SkeletonCards, SmoothSegmentedBar, StatusLabel } from '../components/common/UIPrimitives';
import { HomeBannerCarousel } from '../components/home/HomeBannerCarousel';
import { TournamentCard } from '../components/tournament/TournamentCard';

export const HomeDashboard: React.FC = () => {
  const { firebaseUser, profile, isAdmin } = useAuth();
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
    <div className="space-y-5">
      {/* Admin-Controlled Promo / Guide Banner Carousel */}
      <HomeBannerCarousel isAdmin={isAdmin} />

      {/* Live Announcements Strip (shown only when active announcements exist) */}
      {announcements.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl px-4 py-3 space-y-2">
          {announcements.map((ann) => (
            <div key={ann.id} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span className="font-semibold text-slate-900 truncate">{ann.title}</span>
                <span className="text-slate-500 truncate hidden sm:inline">— {ann.body}</span>
              </div>
              <StatusLabel status={ann.priority === 'high' ? 'live' : 'active'} />
            </div>
          ))}
        </section>
      )}

      {/* Tournaments Section */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Tournaments
            </h2>
            {isAdmin && tournaments.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#2563EB]" />
                {seeding ? 'Seeding...' : 'Seed Demo'}
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-72">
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

        {/* Compact Smooth Filter Row */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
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

          <div className="no-scrollbar flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-xl overflow-x-auto max-w-full shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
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
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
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
