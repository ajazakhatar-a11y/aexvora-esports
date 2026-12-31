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
    a: 'Top up your arena wallet directly via UPI with your preferred app (Google Pay, PhonePe, Paytm, BHIM), join entry lobbies cleanly, and request prize withdrawals straight to your UPI ID.',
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
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col overflow-x-hidden">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          <Link to="/" className="shrink-0 focus:outline-none">
            <ClutchZoneLogo size="sm" />
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <Link to="/tournaments" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Tournaments
            </Link>
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <Link to="/leaderboard" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Leaderboard
            </Link>
            <a href="#mobile-install" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Install App
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="header" />
            </div>
            <Link
              to="/auth"
              className="inline-flex items-center px-4 py-2 min-h-[40px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-16">
        {/* Crisp Editorial Esports Hero Split */}
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-7">
              <div className="space-y-4">
                <p className="text-xs font-semibold text-[#2563EB]">
                  Free Fire community esports arena
                </p>
                <h1 className="font-display text-[clamp(2rem,3.6vw,3.15rem)] font-extrabold text-slate-900 leading-[1.08] tracking-tight text-balance">
                  Compete in verified Free Fire tournaments on web and mobile
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  Join solo, duo, and squad lobbies, pay entry directly from your wallet, unlock
                  Room ID and password inside the app, and withdraw winnings via UPI.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Enter Arena
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/tournaments"
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  Browse Tournaments
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-slate-100 text-xs">
                <div>
                  <p className="text-slate-500">Formats</p>
                  <p className="text-slate-900 font-semibold mt-0.5">Solo · Duo · Squad</p>
                </div>
                <div>
                  <p className="text-slate-500">Room Access</p>
                  <p className="text-slate-900 font-semibold mt-0.5">In-App ID &amp; Pass</p>
                </div>
                <div>
                  <p className="text-slate-500">Payouts</p>
                  <p className="text-slate-900 font-semibold mt-0.5">Verified UPI Wallet</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 min-h-[240px] lg:min-h-full relative bg-slate-900">
              <img
                src={HERO_ARENA_URL}
                alt="CLUTCHZONE Free Fire esports tournament arena"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
            </div>
          </div>
        </section>

        {/* Active Tournaments Preview */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                Active Tournaments
              </h2>
              <p className="text-sm text-slate-500">
                Open community lobbies with live slot counts and prize pools
              </p>
            </div>
            <Link
              to="/tournaments"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap shrink-0"
            >
              View all tournaments
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loading ? (
            <SkeletonCards count={3} />
          ) : showcaseTournaments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  New Lobbies Opening Shortly
                </h3>
                <p className="text-sm text-slate-500">
                  Sign in to check upcoming schedules, build your squad, and enable match alerts.
                </p>
              </div>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shrink-0 transition-colors"
              >
                Create Player Account
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {showcaseTournaments.map((t) => (
                <TournamentCard key={t.id} tournament={t} />
              ))}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Built for Fast Match Flow
            </h2>
            <p className="text-sm text-slate-500">
              Clear entry verification, room security, and transparent standings from lobby to payout
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-2"
              >
                <p className="font-mono text-xs font-bold text-[#2563EB]">{item.step}</p>
                <h3 className="font-display text-lg font-bold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-slate-900">Protected Room Credentials</p>
                <p className="text-slate-600">Room ID and password stay hidden until slot verification.</p>
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <Wallet className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-slate-900">Direct UPI Wallet</p>
                <p className="text-slate-600">Fast app-launch deposits and audited rupee ledger history.</p>
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <Trophy className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-slate-900">Live Standings</p>
                <p className="text-slate-600">Placement and per-kill totals synced to global leaderboards.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Direct Browser Install Section */}
        <section id="mobile-install">
          <div className="bg-slate-900 rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center text-white">
            <div className="lg:col-span-8 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#93C5FD]">
                <Smartphone className="w-4 h-4" />
                <span>Direct web app installation</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white text-balance">
                Install CLUTCHZONE straight from your browser
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
                No Google Play download required. Open CLUTCHZONE in Chrome on Android or Safari on iPhone
                and add it to your home screen for full-screen app performance and match alerts.
              </p>
            </div>
            <div className="lg:col-span-4 space-y-3">
              <PWAInstallButton variant="inline" />
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <ShieldCheck className="w-4 h-4 text-[#93C5FD] shrink-0" />
                <span>HTTPS encrypted · Android &amp; iOS</span>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl px-5 sm:px-6">
            {FAQS.map((faq) => (
              <div key={faq.q} className="py-4 space-y-1">
                <h3 className="text-sm font-semibold text-slate-900">{faq.q}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 text-slate-500 py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <ClutchZoneLogo size="sm" />
            <span>·</span>
            <span>Competitive Free Fire Community Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <Link to="/contact" className="hover:text-slate-900 transition-colors">
              Contact Us
            </Link>
            <Link to="/tournaments" className="hover:text-slate-900 transition-colors">
              Tournaments
            </Link>
            <Link to="/leaderboard" className="hover:text-slate-900 transition-colors">
              Leaderboard
            </Link>
            <Link to="/auth" className="hover:text-slate-900 transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
