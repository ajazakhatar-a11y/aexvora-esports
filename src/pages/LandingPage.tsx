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
    bar: 'from-[#38BDF8] to-[#2563EB]',
    numColor: 'text-[#2563EB]',
  },
  {
    step: '02.',
    title: 'Verify UID & Reserve Slot',
    detail: 'Enter your Free Fire UID and in-game username to lock your tournament slot atomically.',
    bar: 'from-[#2563EB] to-[#4F46E5]',
    numColor: 'text-[#3730A3]',
  },
  {
    step: '03.',
    title: 'Unlock Room ID & Password',
    detail: 'Registered players receive Room ID and password directly inside the match card before start.',
    bar: 'from-[#4F46E5] to-[#6366F1]',
    numColor: 'text-[#4F46E5]',
  },
  {
    step: '04.',
    title: 'Track Standings & Withdraw',
    detail: 'Verified results update rankings automatically, with fast wallet top-ups and UPI payouts.',
    bar: 'from-[#6366F1] to-[#7C3AED]',
    numColor: 'text-[#6D28D9]',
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
    <div className="min-h-screen cz-rainbow-canvas text-[#0F1D35] flex flex-col overflow-x-hidden">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-[#0F1D35]/96 via-[#172B52]/96 to-[#241D54]/96 backdrop-blur-xl shadow-lg">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-8">
          <Link to="/" className="shrink-0 focus:outline-none">
            <ClutchZoneLogo size="sm" inverted />
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-semibold text-sky-100/85"
          >
            <Link to="/tournaments" className="hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0">
              Tournaments
            </Link>
            <a href="#how-it-works" className="hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <Link to="/leaderboard" className="hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0">
              Leaderboard
            </Link>
            <a href="#mobile-install" className="hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0">
              Install App
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="header" />
            </div>
            <Link
              to="/auth"
              className="inline-flex items-center px-4 py-2 rounded-xl cz-grad-brand text-white text-xs font-bold hover:opacity-95 transition-all whitespace-nowrap shrink-0 shadow-md"
            >
              Sign In
            </Link>
          </div>
        </div>
        <div className="h-[3px] w-full cz-rainbow-bar" />
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-16">
        {/* Unified Esports Hero Split */}
        <section className="cz-hero-navy rounded-3xl overflow-hidden relative">
          <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar z-10" />
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6 relative z-10">
              <div className="space-y-4">
                <p className="text-xs font-mono font-bold tracking-widest cz-text-gradient-hero">
                  FREE FIRE COMMUNITY ESPORTS ARENA
                </p>
                <h1 className="font-display text-[clamp(1.75rem,4vw,3.5rem)] font-extrabold text-white leading-[1.1] tracking-tight text-balance break-words">
                  Compete in verified Free Fire tournaments on web and mobile
                </h1>
                <p className="text-sm sm:text-base text-sky-100/85 leading-relaxed max-w-xl">
                  Join solo, duo, and squad lobbies, pay entry directly from your wallet, get instant
                  Room ID and password access, and withdraw winnings via UPI without needing Google Play.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl cz-grad-brand text-white text-sm font-extrabold hover:opacity-95 transition-all whitespace-nowrap shrink-0 shadow-[0_10px_24px_-6px_rgba(79,70,229,0.55)]"
                >
                  Enter Arena
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/tournaments"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white/12 border border-white/28 text-white text-sm font-bold hover:bg-white/20 transition-all whitespace-nowrap shrink-0 backdrop-blur-sm"
                >
                  Browse Tournaments
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15 text-xs">
                <div>
                  <p className="text-sky-200/75">Formats</p>
                  <p className="text-[#7DD3FC] font-bold mt-0.5">Solo · Duo · Squad</p>
                </div>
                <div>
                  <p className="text-sky-200/75">Room Access</p>
                  <p className="text-[#A5B4FC] font-bold mt-0.5">Instant In-App ID</p>
                </div>
                <div>
                  <p className="text-sky-200/75">Payouts</p>
                  <p className="text-[#C4B5FD] font-bold mt-0.5">Verified UPI Wallet</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 min-h-[220px] lg:min-h-[380px] relative bg-[#0F1D35]">
              <img
                src={HERO_ARENA_URL}
                alt="CLUTCHZONE Free Fire esports tournament arena"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#172B52] via-[#2E1F63]/35 to-transparent hidden lg:block" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F1D35] via-[#241D54]/25 to-transparent lg:hidden" />
            </div>
          </div>
        </section>

        {/* Public Live Tournaments Preview */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold cz-text-gradient-brand">
                Active Tournaments
              </h2>
              <p className="text-xs sm:text-sm text-[#4A607A]">
                Open community lobbies · Real-time slot counts and prize pools
              </p>
            </div>
            <Link
              to="/tournaments"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2563EB] hover:text-[#6D28D9] whitespace-nowrap shrink-0"
            >
              View all tournaments
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <SkeletonCards count={3} />
          ) : showcaseTournaments.length === 0 ? (
            <div className="cz-glass rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-[#102A43]">
                  New Lobbies Opening Shortly
                </h3>
                <p className="text-xs text-[#4A607A]">
                  Sign in to check upcoming schedules, build your squad, and enable match alerts.
                </p>
              </div>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl cz-grad-brand text-white text-xs font-bold hover:opacity-95 shrink-0 shadow-md"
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

        {/* How It Works — Distinct Rainbow Gradient Pair per Card */}
        <section id="how-it-works" className="space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#102A43]">
              Built for Fast Match Flow
            </h2>
            <p className="text-xs sm:text-sm text-[#4A607A]">
              Clear entry verification, room security, and transparent standings from lobby to payout
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.step}
                className="cz-glass rounded-2xl overflow-hidden hover:-translate-y-0.5 transition-transform"
              >
                <div className={`h-1.5 w-full bg-gradient-to-r ${item.bar}`} />
                <div className="p-5 sm:p-6 space-y-2">
                  <p className={`font-mono text-xs font-extrabold ${item.numColor}`}>{item.step}</p>
                  <h3 className="font-display text-lg font-bold text-[#102A43]">{item.title}</h3>
                  <p className="text-sm text-[#4A607A] leading-relaxed">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="cz-glass rounded-2xl p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4 text-white" />
              </div>
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#0F1D35]">Protected Room Credentials</p>
                <p className="text-[#475569]">Room ID and password stay hidden until slot verification.</p>
              </div>
            </div>
            <div className="cz-glass rounded-2xl p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4 text-white" />
              </div>
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#0F1D35]">PhonePe &amp; UPI Wallet</p>
                <p className="text-[#475569]">UTR deposit approval and audited rupee ledger history.</p>
              </div>
            </div>
            <div className="cz-glass rounded-2xl p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 text-white" />
              </div>
              <div className="space-y-0.5 text-xs">
                <p className="font-bold text-[#0F1D35]">Live Standings</p>
                <p className="text-[#475569]">Placement and per-kill totals synced to global leaderboards.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Direct Browser Install Section */}
        <section id="mobile-install" className="space-y-4">
          <div className="bg-gradient-to-r from-[#172B52] via-[#2563EB] to-[#6D28D9] rounded-3xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center text-white shadow-[0_18px_40px_-14px_rgba(37,99,235,0.45)]">
            <div className="lg:col-span-8 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-[#7DD3FC]">
                <Smartphone className="w-4 h-4" />
                <span>DIRECT WEB APP INSTALLATION</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Install CLUTCHZONE straight from your browser
              </h2>
              <p className="text-sm text-sky-50/90 leading-relaxed">
                No Google Play download required. Open CLUTCHZONE in Chrome on Android or Safari on iPhone
                and add it to your home screen for full-screen app performance and match alerts.
              </p>
            </div>
            <div className="lg:col-span-4 space-y-3">
              <PWAInstallButton variant="inline" />
              <div className="flex items-center gap-2 text-[11px] text-sky-100/90">
                <ShieldCheck className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                <span>HTTPS encrypted · Works on Android &amp; iOS</span>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-[#102A43]">
            Frequently Asked Questions
          </h2>
          <div className="divide-y divide-[#102A43]/10 cz-glass rounded-2xl px-5 sm:px-6">
            {FAQS.map((faq) => (
              <div key={faq.q} className="py-4 space-y-1.5">
                <h3 className="text-sm font-bold text-[#102A43]">{faq.q}</h3>
                <p className="text-xs sm:text-sm text-[#4A607A] leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-gradient-to-r from-[#0F1D35] via-[#152548] to-[#1F1B4D] text-sky-100/80 py-8 px-4 sm:px-6">
        <div className="h-[3px] w-full cz-rainbow-bar mb-6 rounded-full" />
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <ClutchZoneLogo size="sm" inverted />
            <span>·</span>
            <span>Competitive Free Fire Community Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/contact" className="hover:text-[#7DD3FC] transition-colors">
              Contact Us
            </Link>
            <Link to="/tournaments" className="hover:text-[#7DD3FC] transition-colors">
              Tournaments
            </Link>
            <Link to="/leaderboard" className="hover:text-[#7DD3FC] transition-colors">
              Leaderboard
            </Link>
            <Link to="/auth" className="hover:text-[#7DD3FC] transition-colors">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
