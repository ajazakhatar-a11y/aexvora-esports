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
  TournamentModeFilter,
  formatRupees,
  getErrorMessage,
  matchesTournamentMode,
} from '../utils/format';
import { HERO_ARENA_URL } from '../assets/media';
import { EmptyState, SkeletonCards, StatusLabel } from '../components/common/UIPrimitives';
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

  const filteredTournaments = tournaments.filter((t) => {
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
      {/* Compact Arena Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#13151A]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-mono tracking-widest text-[#A3FF12]">
                COMPETE · DOMINATE · CONQUER
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F7FA] leading-tight">
                {profile ? `Hey, ${profile.username}` : 'CLUTCHZONE'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/wallet"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0C0E] border border-white/10 text-xs font-mono font-semibold text-[#F5F7FA] hover:border-[#A3FF12]/40 transition-colors"
              >
                <Coins className="w-3.5 h-3.5 text-[#A3FF12]" />
                <span>{formatRupees(wallet?.availablePoints ?? 0)}</span>
              </Link>
              <Link
                to="/matches"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B0C0E] border border-white/10 text-xs font-medium text-[#F5F7FA] hover:border-[#A3FF12]/40 transition-colors"
              >
                <Swords className="w-3.5 h-3.5 text-[#A3FF12]" />
                <span>Joined: {registeredIds.size}</span>
              </Link>
              {!firebaseUser && (
                <Link
                  to="/auth"
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] transition-colors"
                >
                  Sign In
                </Link>
              )}
              {isAdmin && tournaments.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedDemo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A1D24] border border-[#A3FF12]/40 text-[#A3FF12] font-semibold text-xs hover:bg-[#252932] cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  {seeding ? 'Seeding...' : 'Seed Demo'}
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 h-24 sm:h-28 lg:h-auto lg:min-h-[116px] relative bg-[#0B0C0E]">
            <img
              src={HERO_ARENA_URL}
              alt="CLUTCHZONE"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#13151A] via-[#13151A]/40 to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#13151A] via-[#13151A]/30 to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* Compact Notice Strip (only shown if announcements exist) */}
      {announcements.length > 0 && (
        <section className="bg-[#13151A] border border-white/8 rounded-2xl px-4 py-3 space-y-2">
          {announcements.map((ann) => (
            <div key={ann.id} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Megaphone className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                <span className="font-semibold text-[#F5F7FA] truncate">{ann.title}</span>
                <span className="text-[#8E95A5] truncate hidden sm:inline">— {ann.body}</span>
              </div>
              <StatusLabel status={ann.priority === 'high' ? 'live' : 'active'} />
            </div>
          ))}
        </section>
      )}

      {/* All Tournaments */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
            All Tournaments
          </h3>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#8E95A5] absolute left-3.5 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or map..."
              className="w-full bg-[#13151A] border border-white/10 rounded-xl pl-10 pr-3.5 py-2 text-sm text-[#F5F7FA] focus:outline-none focus:border-[#A3FF12]"
            />
          </div>
        </div>

        {/* Clean Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#13151A] border border-white/8 rounded-xl">
            {(['all', 'solo', 'duo', 'squad'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  formatFilter === fmt
                    ? 'bg-[#A3FF12] text-[#0B0C0E]'
                    : 'text-[#8E95A5] hover:text-white'
                }`}
              >
                {fmt === 'all' ? 'All' : fmt.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#13151A] border border-white/8 rounded-xl overflow-x-auto max-w-full">
            {TOURNAMENT_MODE_OPTIONS.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setModeFilter(mode.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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
        ) : filteredTournaments.length === 0 ? (
          <EmptyState
            title="No Tournaments Found"
            description={
              tournaments.length === 0 && isAdmin
                ? 'Create a tournament in Admin or click Seed Demo above.'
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
