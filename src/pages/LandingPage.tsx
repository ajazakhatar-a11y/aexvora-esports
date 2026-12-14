import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, KeyRound, ShieldCheck, Smartphone, Trophy, Wallet } from 'lucide-react';
import { listTournaments } from '../services/tournamentService';
import { Tournament } from '../types';
import { HERO_ARENA_URL } from '../assets/media';
import { ClutchZoneLogo } from '../components/common/Logo';
import { PWAInstallButton } from '../components/common/PWAInstallButton';
import { SkeletonCards } from '../components/common/UIPrimitives';
import { TournamentCard } from '../components/tournament/TournamentCard';

const HOW_IT_WORKS_STEPS = [
  {
    step: '01.',
    title: 'Pick Format & Mode',
    detail: 'Choose from Solo, Duo, or Squad lobbies across Battle Royale and Clash Squad schedules.',
  },
  {
    step: '02.',
    title: 'Verify UID & Reserve Slot',
    detail: 'Enter your Free Fire UID and in-game username to lock your tournament slot atomically.',
  },
  {
    step: '03.',
    title: 'Unlock Room ID & Password',
    detail: 'Registered players receive Room ID and password directly inside the match card before start.',
  },
  {
    step: '04.',
    title: 'Track Standings & Withdraw',
    detail: 'Verified results update rankings automatically, with fast wallet top-ups and UPI payouts.',
  },
];

const FAQS = [
  {
    q: 'Do I need Google Play Store to install CLUTCHZONE?',
    a: 'No. CLUTCHZONE runs directly in your browser and installs onto your Android or iPhone home screen via Chrome (Install App) or Safari (Add to Home Screen).',
  },
  {
    q: 'How do I receive my tournament Room ID and Password?',
    a: 'Once you join a tournament with your Free Fire UID and username, the Room ID and password unlock automatically on the tournament details page before the match starts.',
  },
  {
    q: 'How do wallet deposits and UPI withdrawals work?',
    a: 'Top up your arena wallet using the official PhonePe scanner and UTR verification, join entry lobbies cleanly, and request prize withdrawals directly to your UPI ID.',
  },
];

export const LandingPage: React.FC = () => {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listTournaments(6)
      .then((list) => {
        if (active) setTournaments(list);
      })
      .catch(() => {
        if (active) setTournaments([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const showcaseTournaments = tournaments.slice(0, 3);

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F5F7FA] flex flex-col overflow-x-hidden">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#0B0C0E]/92 backdrop-blur-md border-b border-white/8">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-8">
          <Link to="/" className="shrink-0 focus:outline-none">
            <ClutchZoneLogo size="sm" />
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#8E95A5]"
          >
            <Link
              to="/tournaments"
              className="hover:text-[#F5F7FA] transition-colors whitespace-nowrap shrink-0"
            >
              Tournaments
            </Link>
            <a
              href="#how-it-works"
              className="hover:text-[#F5F7FA] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <Link
              to="/leaderboard"
              className="hover:text-[#F5F7FA] transition-colors whitespace-nowrap shrink-0"
            >
              Leaderboard
            </Link>
            <a
              href="#mobile-install"
              className="hover:text-[#F5F7FA] transition-colors whitespace-nowrap shrink-0"
            >
              Install App
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="header" />
            </div>
            <Link
              to="/auth"
              className="inline-flex items-center px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-16">
        {/* Hero Split */}
        <section className="bg-[#13151A] border border-white/10 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-xs font-mono tracking-widest text-[#A3FF12]">
                  FREE FIRE COMMUNITY ESPORTS ARENA
                </p>
                <h1 className="font-display text-[clamp(1.75rem,4vw,3.5rem)] font-extrabold text-[#F5F7FA] leading-[1.1] tracking-tight text-balance break-words">
                  Compete in verified Free Fire tournaments on web and mobile
                </h1>
                <p className="text-sm sm:text-base text-[#8E95A5] leading-relaxed max-w-xl">
                  Join solo, duo, and squad lobbies, pay entry directly from your wallet, get instant
                  Room ID and password access, and withdraw winnings via UPI without needing Google Play.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#A3FF12] text-[#0B0C0E] text-sm font-bold hover:bg-[#B8FF47] transition-colors whitespace-nowrap shrink-0"
                >
                  Enter Arena
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/tournaments"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0B0C0E] border border-white/12 text-[#F5F7FA] text-sm font-semibold hover:border-[#A3FF12]/40 transition-colors whitespace-nowrap shrink-0"
                >
                  Browse Tournaments
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/8 text-xs">
                <div>
                  <p className="text-[#8E95A5]">Formats</p>
                  <p className="text-[#F5F7FA] font-semibold mt-0.5">Solo · Duo · Squad</p>
                </div>
                <div>
                  <p className="text-[#8E95A5]">Room Access</p>
                  <p className="text-[#F5F7FA] font-semibold mt-0.5">Instant In-App ID</p>
                </div>
                <div>
                  <p className="text-[#8E95A5]">Payouts</p>
                  <p className="text-[#F5F7FA] font-semibold mt-0.5">Verified UPI Wallet</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 min-h-[220px] lg:min-h-[380px] relative bg-[#0B0C0E]">
              <img
                src={HERO_ARENA_URL}
                alt="CLUTCHZONE Free Fire esports tournament arena"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#13151A] via-[#13151A]/35 to-transparent hidden lg:block" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#13151A] via-[#13151A]/25 to-transparent lg:hidden" />
            </div>
          </div>
        </section>

        {/* Public Live Tournaments Preview */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F7FA]">
                Active Tournaments
              </h2>
              <p className="text-xs sm:text-sm text-[#8E95A5]">
                Open community lobbies · Real-time slot counts and prize pools
              </p>
            </div>
            <Link
              to="/tournaments"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A3FF12] hover:underline whitespace-nowrap shrink-0"
            >
              View all tournaments
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <SkeletonCards count={3} />
          ) : showcaseTournaments.length === 0 ? (
            <div className="bg-[#13151A] border border-white/8 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-[#F5F7FA]">
                  New Lobbies Opening Shortly
                </h3>
                <p className="text-xs text-[#8E95A5]">
                  Sign in to check upcoming schedules, build your squad, and enable match alerts.
                </p>
              </div>
              <Link
                to="/auth"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] shrink-0"
              >
                Create Player Account
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {showcaseTournaments.map((t) => (
                <TournamentCard key={t.id} tournament={t} />
              ))}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F7FA]">
              Built for Fast Match Flow
            </h2>
            <p className="text-xs sm:text-sm text-[#8E95A5]">
              Clear entry verification, room security, and transparent standings from lobby to payout
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="bg-[#13151A] border border-white/8 rounded-xl p-5 sm:p-6 space-y-2"
              >
                <p className="font-mono text-xs font-bold text-[#A3FF12]">{item.step}</p>
                <h3 className="font-display text-lg font-bold text-[#F5F7FA]">{item.title}</h3>
                <p className="text-sm text-[#8E95A5] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-[#13151A] border border-white/8 rounded-xl p-4 flex items-start gap-3">
              <KeyRound className="w-4 h-4 text-[#A3FF12] mt-0.5 shrink-0" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-[#F5F7FA]">Protected Room Credentials</p>
                <p className="text-[#8E95A5]">Room ID and password stay hidden until slot verification.</p>
              </div>
            </div>
            <div className="bg-[#13151A] border border-white/8 rounded-xl p-4 flex items-start gap-3">
              <Wallet className="w-4 h-4 text-[#A3FF12] mt-0.5 shrink-0" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-[#F5F7FA]">PhonePe &amp; UPI Wallet</p>
                <p className="text-[#8E95A5]">UTR deposit approval and audited rupee ledger history.</p>
              </div>
            </div>
            <div className="bg-[#13151A] border border-white/8 rounded-xl p-4 flex items-start gap-3">
              <Trophy className="w-4 h-4 text-[#A3FF12] mt-0.5 shrink-0" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-[#F5F7FA]">Live Standings</p>
                <p className="text-[#8E95A5]">Placement and per-kill totals synced to global leaderboards.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Direct Browser Install Section */}
        <section id="mobile-install" className="space-y-4">
          <div className="bg-[#13151A] border border-[#A3FF12]/25 rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono text-[#A3FF12]">
                <Smartphone className="w-4 h-4" />
                <span>DIRECT WEB APP INSTALLATION</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#F5F7FA]">
                Install CLUTCHZONE straight from your browser
              </h2>
              <p className="text-sm text-[#8E95A5] leading-relaxed">
                No Google Play download required. Open CLUTCHZONE in Chrome on Android or Safari on iPhone
                and add it to your home screen for full-screen app performance and match alerts.
              </p>
            </div>
            <div className="lg:col-span-4 space-y-3">
              <PWAInstallButton variant="inline" />
              <div className="flex items-center gap-2 text-[11px] text-[#8E95A5]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#A3FF12] shrink-0" />
                <span>HTTPS encrypted · Works on Android &amp; iOS</span>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-[#F5F7FA]">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-white/8 bg-[#13151A] border border-white/8 rounded-xl px-5 sm:px-6">
            {FAQS.map((faq) => (
              <div key={faq.q} className="py-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-[#F5F7FA]">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-[#8E95A5] leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/8 bg-[#0B0C0E] py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8E95A5]">
          <div className="flex items-center gap-3">
            <ClutchZoneLogo size="sm" />
            <span>·</span>
            <span>Competitive Free Fire Community Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/tournaments" className="hover:text-[#F5F7FA] transition-colors">
              Tournaments
            </Link>
            <Link to="/leaderboard" className="hover:text-[#F5F7FA] transition-colors">
              Leaderboard
            </Link>
            <Link to="/auth" className="hover:text-[#F5F7FA] transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
