import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Download, KeyRound, ShieldCheck, Smartphone, Trophy, Wallet } from 'lucide-react';
import { listTournaments } from '../services/tournamentService';
import { Tournament } from '../types';
import { HERO_ARENA_URL } from '../assets/media';
import { ClutchZoneLogo } from '../components/common/Logo';
import { PWAInstallButton } from '../components/common/PWAInstallButton';
import { SkeletonCards } from '../components/common/UIPrimitives';
import { TournamentCard } from '../components/tournament/TournamentCard';

const APK_DOWNLOAD_URL =
  'https://github.com/ajazakhatar-a11y/aexvora-esports/releases/download/V1.0.0/CLUTCHZONE.apk';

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
    a: 'No. Tap Download APK to get the official Android app directly, or install CLUTCHZONE onto your Android or iPhone home screen via Chrome (Install App) or Safari (Add to Home Screen).',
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
    <div className="cz-app-dark relative min-h-screen text-slate-100 flex flex-col overflow-x-hidden">
      {/* Ambient Dark Blue / Dark Sky Blue / Dark Red Glowing Background (same as AppShell) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-40 -left-32 w-[520px] h-[520px] rounded-full cz-ambient-glow-blue blur-3xl opacity-80" />
        <div className="absolute top-[18%] -right-40 w-[480px] h-[480px] rounded-full cz-ambient-glow-sky blur-3xl opacity-70" />
        <div className="absolute -bottom-44 left-[26%] w-[560px] h-[560px] rounded-full cz-ambient-glow-red blur-3xl opacity-75" />
      </div>

      {/* Frosted Glowing 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#070E1F]/88 backdrop-blur-xl border-b border-[#38BDF8]/18 shadow-[0_8px_28px_-14px_rgba(2,6,23,0.92)]">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          <Link to="/" className="shrink-0 focus:outline-none">
            <ClutchZoneLogo size="sm" inverted />
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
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

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={APK_DOWNLOAD_URL}
              download="CLUTCHZONE.apk"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[40px] rounded-xl border border-[#38BDF8]/30 bg-[#0B1730] hover:bg-[#11244A] hover:border-[#38BDF8]/55 text-white text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 shadow-[0_0_16px_-8px_rgba(56,189,248,0.5)]"
            >
              <Download className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span className="hidden sm:inline">Download APK</span>
              <span className="sm:hidden">APK</span>
            </a>
            <Link
              to="/auth"
              className="inline-flex items-center px-4 py-2 min-h-[40px] rounded-xl cz-glow-btn text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          </div>
        </div>
        <div aria-hidden="true" className="h-[2px] w-full cz-glow-line opacity-85" />
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-16">
        {/* Crisp Editorial Esports Hero Split */}
        <section className="relative cz-glow-card rounded-2xl overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] cz-glow-line" />
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-7">
              <div className="space-y-4">
                <p className="text-xs font-semibold text-[#7DD3FC]">
                  Free Fire community esports arena
                </p>
                <h1 className="font-display text-[clamp(2rem,3.6vw,3.15rem)] font-extrabold text-white leading-[1.08] tracking-tight text-balance">
                  Compete in verified Free Fire tournaments on web and mobile
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                  Join solo, duo, and squad lobbies, pay entry directly from your wallet, unlock
                  Room ID and password inside the app, and withdraw winnings via UPI.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={APK_DOWNLOAD_URL}
                  download="CLUTCHZONE.apk"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl cz-glow-btn text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  Download APK
                </a>
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl cz-glow-btn-red text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0"
                >
                  Enter Arena
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/tournaments"
                  className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-xl border border-[#38BDF8]/30 bg-[#0B1730] hover:bg-[#11244A] hover:border-[#38BDF8]/55 text-slate-100 hover:text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0"
                >
                  Browse Tournaments
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#38BDF8]/15 text-xs">
                <div>
                  <p className="text-slate-400">Formats</p>
                  <p className="text-white font-semibold mt-0.5">Solo · Duo · Squad</p>
                </div>
                <div>
                  <p className="text-slate-400">Room Access</p>
                  <p className="text-[#7DD3FC] font-semibold mt-0.5">In-App ID &amp; Pass</p>
                </div>
                <div>
                  <p className="text-slate-400">Payouts</p>
                  <p className="text-[#FCA5A5] font-semibold mt-0.5">Verified UPI Wallet</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 min-h-[240px] lg:min-h-full relative bg-[#070E1F]">
              <img
                src={HERO_ARENA_URL}
                alt="CLUTCHZONE Free Fire esports tournament arena"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover lg:absolute lg:inset-0"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#0A1120] via-[#0A1120]/25 to-[#7F1D1D]/20"
              />
            </div>
          </div>
        </section>

        {/* Active Tournaments Preview */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Active Tournaments
              </h2>
              <p className="text-sm text-slate-400">
                Open community lobbies with live slot counts and prize pools
              </p>
            </div>
            <Link
              to="/tournaments"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7DD3FC] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              View all tournaments
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {loading ? (
            <SkeletonCards count={3} variant="dark" />
          ) : showcaseTournaments.length === 0 ? (
            <div className="relative overflow-hidden cz-glow-card rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-white">
                  New Lobbies Opening Shortly
                </h3>
                <p className="text-sm text-slate-400">
                  Sign in to check upcoming schedules, build your squad, and enable match alerts.
                </p>
              </div>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-xl cz-glow-btn text-white text-sm font-semibold shrink-0 transition-all"
              >
                Create Player Account
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {showcaseTournaments.map((t) => (
                <TournamentCard key={t.id} tournament={t} variant="dark" />
              ))}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="space-y-6">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Built for Fast Match Flow
            </h2>
            <p className="text-sm text-slate-400">
              Clear entry verification, room security, and transparent standings from lobby to payout
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HOW_IT_WORKS_STEPS.map((item, idx) => (
              <div
                key={item.step}
                className="relative overflow-hidden cz-glow-card cz-glow-card-hover rounded-2xl p-5 sm:p-6 space-y-2"
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${
                    idx % 2 === 1 ? 'cz-glow-line-red' : 'cz-glow-line'
                  }`}
                />
                <p
                  className={`font-mono text-xs font-bold ${
                    idx % 2 === 1 ? 'text-[#F87171]' : 'text-[#38BDF8]'
                  }`}
                >
                  {item.step}
                </p>
                <h3 className="font-display text-lg font-bold text-white">{item.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="cz-glow-inset rounded-xl p-4 flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-[#38BDF8] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-white">Protected Room Credentials</p>
                <p className="text-slate-400">Room ID and password stay hidden until slot verification.</p>
              </div>
            </div>
            <div className="cz-glow-inset rounded-xl p-4 flex items-start gap-3">
              <Wallet className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-white">Direct UPI Wallet</p>
                <p className="text-slate-400">Fast app-launch deposits and audited rupee ledger history.</p>
              </div>
            </div>
            <div className="cz-glow-inset rounded-xl p-4 flex items-start gap-3">
              <Trophy className="w-5 h-5 text-[#7DD3FC] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-white">Live Standings</p>
                <p className="text-slate-400">Placement and per-kill totals synced to global leaderboards.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Direct Browser Install Section */}
        <section id="mobile-install">
          <div className="relative overflow-hidden cz-glow-card-red rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center text-white">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line-red" />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full cz-ambient-glow-sky blur-3xl opacity-55"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full cz-ambient-glow-red blur-3xl opacity-65"
            />
            <div className="relative z-10 lg:col-span-8 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#7DD3FC]">
                <Smartphone className="w-4 h-4 text-[#38BDF8]" />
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
            <div className="relative z-10 lg:col-span-4 space-y-3">
              <a
                href={APK_DOWNLOAD_URL}
                download="CLUTCHZONE.apk"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] flex items-center justify-center gap-2 px-5 py-3 rounded-xl cz-glow-btn text-white text-sm font-semibold transition-all whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                Download APK (v1.0.0)
              </a>
              <PWAInstallButton variant="inline" />
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span>Direct Android APK · HTTPS encrypted</span>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">
            Frequently Asked Questions
          </h2>
          <div className="relative overflow-hidden cz-glow-card rounded-2xl divide-y divide-[#38BDF8]/12 px-5 sm:px-6">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
            {FAQS.map((faq) => (
              <div key={faq.q} className="py-4 space-y-1">
                <h3 className="text-sm font-semibold text-white">{faq.q}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 bg-[#070E1F]/90 backdrop-blur-xl border-t border-[#38BDF8]/18 text-slate-400 py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <ClutchZoneLogo size="sm" inverted />
            <span className="text-[#38BDF8]/40">·</span>
            <span>Competitive Free Fire Community Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-medium">
            <Link to="/contact" className="hover:text-[#7DD3FC] transition-colors">
              Contact Us
            </Link>
            <Link to="/terms" className="hover:text-[#7DD3FC] transition-colors">
              Terms &amp; Conditions
            </Link>
            <Link to="/privacy" className="hover:text-[#7DD3FC] transition-colors">
              Privacy Policy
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
