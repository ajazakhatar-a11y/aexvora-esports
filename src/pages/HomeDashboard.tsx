import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Coins,
  Megaphone,
  PlusCircle,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listAnnouncements } from '../services/adminService';
import { listLeaderboard } from '../services/leaderboardService';
import {
  listTournaments,
  listUserRegistrations,
  seedDemonstrationArena,
} from '../services/tournamentService';
import { Announcement, LeaderboardEntry, Tournament } from '../types';
import { EmptyState, SkeletonCards, StatusLabel } from '../components/common/UIPrimitives';
import { TournamentCard } from '../components/tournament/TournamentCard';

export const HomeDashboard: React.FC = () => {
  const { firebaseUser, profile, wallet, isAdmin, notifications } = useAuth();
  const { showToast } = useToast();

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(new Set());
  const [winners, setWinners] = useState<LeaderboardEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [trns, lb, anns] = await Promise.all([
        listTournaments(30),
        listLeaderboard('overall'),
        listAnnouncements(true),
      ]);
      setTournaments(trns);
      setWinners(lb.slice(0, 5));
      setAnnouncements(anns.slice(0, 4));

      if (firebaseUser) {
        const regs = await listUserRegistrations(firebaseUser.uid);
        setRegisteredIds(new Set(regs.map((r) => r.tournamentId)));
      }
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
      showToast('Demonstration tournaments, match, and leaderboard seeded.', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed demo data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const featuredTournaments = tournaments.filter((t) => t.featured).slice(0, 3);
  const liveTournaments = tournaments.filter((t) => t.status === 'live').slice(0, 3);
  const upcomingTournaments = tournaments
    .filter((t) => t.status === 'upcoming' || t.status === 'registration_open')
    .slice(0, 3);
  const freeTournaments = tournaments.filter((t) => t.entryType === 'free').slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Hero / Welcome Section */}
      <section className="relative rounded-xl overflow-hidden border border-white/10 bg-[#13151A]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs font-mono tracking-widest text-[#A3FF12]">
                COMPETE · DOMINATE · CONQUER
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-bold text-[#F5F7FA] leading-[1.05] text-balance">
                {profile
                  ? `Welcome back, ${profile.username}`
                  : 'Professional Community Esports Tournaments'}
              </h2>
              <p className="text-sm text-[#8E95A5] max-w-xl leading-relaxed">
                Enter free community Free Fire brackets across Solo, Duo, and Squad divisions.
                Atomic slot locks, private lobby credentials, verified scorecards, and live
                standings.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/tournaments"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] transition-colors whitespace-nowrap"
              >
                <Trophy className="w-4 h-4" />
                Browse Tournaments
              </Link>
              {!firebaseUser ? (
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1A1D24] border border-white/10 text-[#F5F7FA] font-semibold text-sm hover:bg-[#252932] transition-colors whitespace-nowrap"
                >
                  Sign In / Join Arena
                </Link>
              ) : (
                <Link
                  to="/matches"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1A1D24] border border-white/10 text-[#F5F7FA] font-semibold text-sm hover:bg-[#252932] transition-colors whitespace-nowrap"
                >
                  <Swords className="w-4 h-4 text-[#A3FF12]" />
                  My Matches & Room IDs
                </Link>
              )}
              {isAdmin && tournaments.length === 0 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedDemo}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D24] border border-[#A3FF12]/40 text-[#A3FF12] font-semibold text-sm hover:bg-[#252932] cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  {seeding ? 'Seeding Demo...' : 'Seed Demo Arena'}
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 min-h-[220px] relative bg-[#0B0C0E]">
            <img
              src="/src/assets/images/hero_esports_arena_1797130820939.jpg"
              alt="AEXVORA ESPORTS Tournament Stage"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:absolute lg:inset-0"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#13151A] via-transparent to-transparent hidden lg:block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#13151A] via-transparent to-transparent lg:hidden" />
          </div>
        </div>
      </section>

      {/* Player Stats & Quick Actions Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#8E95A5]">Active Events</p>
          <p className="font-mono text-2xl font-bold text-[#F5F7FA] tabular-nums">
            {tournaments.filter((t) => t.status === 'registration_open' || t.status === 'live').length}
          </p>
        </div>
        <div className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#8E95A5]">Your Registered</p>
          <p className="font-mono text-2xl font-bold text-[#A3FF12] tabular-nums">
            {registeredIds.size}
          </p>
        </div>
        <div className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#8E95A5]">Career Points</p>
          <p className="font-mono text-2xl font-bold text-[#F5F7FA] tabular-nums">
            {profile?.stats.totalPoints ?? 0}
          </p>
        </div>
        <div className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#8E95A5]">Virtual Wallet</p>
          <p className="font-mono text-2xl font-bold text-[#F5F7FA] tabular-nums">
            {wallet?.availablePoints ?? 0} VP
          </p>
        </div>
      </section>

      {/* Quick Actions + Player Profile / Notifications Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Quick Actions</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Link
              to="/teams"
              className="p-3.5 rounded-lg bg-[#1A1D24] hover:bg-[#252932] transition-colors space-y-2"
            >
              <Users className="w-5 h-5 text-[#A3FF12]" />
              <p className="text-xs font-semibold text-[#F5F7FA]">Manage Teams</p>
            </Link>
            <Link
              to="/matches"
              className="p-3.5 rounded-lg bg-[#1A1D24] hover:bg-[#252932] transition-colors space-y-2"
            >
              <Swords className="w-5 h-5 text-[#A3FF12]" />
              <p className="text-xs font-semibold text-[#F5F7FA]">Room Details</p>
            </Link>
            <Link
              to="/wallet"
              className="p-3.5 rounded-lg bg-[#1A1D24] hover:bg-[#252932] transition-colors space-y-2"
            >
              <Coins className="w-5 h-5 text-[#A3FF12]" />
              <p className="text-xs font-semibold text-[#F5F7FA]">Points Wallet</p>
            </Link>
            <Link
              to={isAdmin ? '/admin' : '/support'}
              className="p-3.5 rounded-lg bg-[#1A1D24] hover:bg-[#252932] transition-colors space-y-2"
            >
              <Shield className="w-5 h-5 text-[#A3FF12]" />
              <p className="text-xs font-semibold text-[#F5F7FA]">
                {isAdmin ? 'Admin Console' : 'Support Center'}
              </p>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#A3FF12]" />
              Notifications
            </h3>
            <Link to="/notifications" className="text-xs text-[#A3FF12] hover:underline">
              View all
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#8E95A5] py-4">
              {firebaseUser
                ? 'You are caught up. Match reminders and room drops appear here.'
                : 'Sign in to receive registration confirmations and room releases.'}
            </p>
          ) : (
            <div className="divide-y divide-white/6">
              {notifications.slice(0, 3).map((n) => (
                <div key={n.id} className="py-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#F5F7FA] truncate">{n.title}</p>
                    <p className="text-xs text-[#8E95A5] truncate">{n.message}</p>
                  </div>
                  {!n.read && <span className="text-[11px] font-mono text-[#A3FF12]">New</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Featured & Live Tournaments */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
            Featured & Open Tournaments
          </h3>
          <Link
            to="/tournaments"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A3FF12] hover:underline"
          >
            All Tournaments <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {loading ? (
          <SkeletonCards count={3} />
        ) : tournaments.length === 0 ? (
          <EmptyState
            title="No Tournaments Scheduled Yet"
            description={
              isAdmin
                ? 'Create your first tournament in the Admin Dashboard or seed demonstration tournaments above.'
                : 'Tournaments published by AEXVORA administrators will appear here.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {(featuredTournaments.length > 0 ? featuredTournaments : freeTournaments).map((t) => (
              <TournamentCard
                key={t.id}
                tournament={t}
                isRegistered={registeredIds.has(t.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Live & Upcoming Split */}
      {(liveTournaments.length > 0 || upcomingTournaments.length > 0) && (
        <section className="space-y-4">
          <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
            Live & Upcoming Brackets
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {[...liveTournaments, ...upcomingTournaments]
              .filter((t, idx, arr) => arr.findIndex((x) => x.id === t.id) === idx)
              .slice(0, 3)
              .map((t) => (
                <TournamentCard
                  key={t.id}
                  tournament={t}
                  isRegistered={registeredIds.has(t.id)}
                />
              ))}
          </div>
        </section>
      )}

      {/* Recent Winners & Latest Announcements */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Top Standings</h3>
            <Link to="/leaderboard" className="text-xs text-[#A3FF12] hover:underline">
              Full Leaderboard
            </Link>
          </div>
          {winners.length === 0 ? (
            <p className="text-xs text-[#8E95A5] py-4">
              Verified match results will populate top leaderboard performers here.
            </p>
          ) : (
            <div className="divide-y divide-white/6">
              {winners.map((w, idx) => (
                <div key={w.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-sm font-bold text-[#A3FF12] w-6 tabular-nums">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                        {w.subjectName}
                      </p>
                      <p className="text-xs text-[#8E95A5]">
                        {w.wins} Wins · {w.totalKills} Kills{w.isDemo ? ' · Demo' : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#F5F7FA] tabular-nums">
                    {w.totalPoints} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#A3FF12]" />
              Latest Announcements
            </h3>
          </div>
          {announcements.length === 0 ? (
            <p className="text-xs text-[#8E95A5] py-4">No announcements posted yet.</p>
          ) : (
            <div className="divide-y divide-white/6">
              {announcements.map((ann) => (
                <div key={ann.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#F5F7FA]">{ann.title}</p>
                    {ann.isDemo && (
                      <span className="text-[11px] font-mono text-amber-300">Demo</span>
                    )}
                  </div>
                  <p className="text-xs text-[#8E95A5] leading-relaxed">{ann.body}</p>
                  <div className="flex items-center gap-2 text-[11px] text-[#8E95A5]">
                    <span>{ann.authorName}</span>
                    <span>·</span>
                    <StatusLabel status={ann.priority === 'high' ? 'live' : 'active'} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
