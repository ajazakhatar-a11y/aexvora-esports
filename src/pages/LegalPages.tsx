import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';

export const TermsPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="space-y-1.5">
        <Link
          to="/signup"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#7DD3FC] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </Link>
        <div className="flex items-center gap-2 pt-1">
          <FileText className="w-5 h-5 text-[#38BDF8] shrink-0" />
          <h2 className="font-display text-2xl font-bold text-white">
            Terms and Conditions
          </h2>
        </div>
        <p className="text-xs text-slate-400">CLUTCHZONE Competitive Esports Platform</p>
      </div>

      <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 sm:p-6 space-y-5 text-sm text-slate-300 leading-relaxed">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">1. Account Eligibility &amp; Security</h3>
          <p className="text-slate-300">
            Players are responsible for keeping their CLUTCHZONE login credentials confidential. Never share your Free Fire account password with anyone. CLUTCHZONE only asks for your public in-game name (IGN) and numeric UID for match verification.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">2. Fair Play &amp; Anti-Cheat</h3>
          <p className="text-slate-300">
            All participants must follow tournament-specific rules, slot schedules, and map restrictions. Cheating, hacks, scripts, unauthorized emulators, teaming in solo matches, or submitting doctored scorecards results in disqualification and account suspension.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">3. Wallet, Kill Rewards &amp; Withdrawals</h3>
          <p className="text-slate-300">
            Wallet top-ups and withdrawal requests are reviewed against bank settlement records before approval or reversal. Per-kill rewards are calculated from verified match results and credited by authorized admins before withdrawal.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">4. Match Disputes &amp; Admin Decisions</h3>
          <p className="text-slate-300">
            Disputes regarding placements or kills must be filed through the in-app Support section with valid scorecard evidence. Administrative decisions following review are recorded in the platform audit trail.
          </p>
        </div>

        <div className="pt-3 border-t border-[#38BDF8]/15 text-xs text-slate-400">
          Questions about these terms? Visit our{' '}
          <Link to="/contact" className="font-semibold text-[#7DD3FC] hover:underline">
            Contact Us
          </Link>{' '}
          page.
        </div>
      </section>
    </div>
  );
};

export const PrivacyPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="space-y-1.5">
        <Link
          to="/signup"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-[#7DD3FC] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </Link>
        <div className="flex items-center gap-2 pt-1">
          <ShieldCheck className="w-5 h-5 text-[#38BDF8] shrink-0" />
          <h2 className="font-display text-2xl font-bold text-white">
            Privacy Policy
          </h2>
        </div>
        <p className="text-xs text-slate-400">CLUTCHZONE Competitive Esports Platform</p>
      </div>

      <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 sm:p-6 space-y-5 text-sm text-slate-300 leading-relaxed">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">1. Information We Collect</h3>
          <p className="text-slate-300">
            We store only the details needed to operate player accounts and tournaments: your name, username, optional phone number or email, Free Fire IGN/UID, match participation history, and wallet transaction records.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">2. Private vs. Public Data</h3>
          <p className="text-slate-300">
            Your email address, phone number, and personal account details are stored in protected private records accessible only to you and authorized administrators. Public leaderboards and profiles show only competitive fields such as username, stats, and in-game details.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">3. Payment Verification Records</h3>
          <p className="text-slate-300">
            Payment order IDs, amounts, and verification statuses for wallet deposits and withdrawals are restricted to your account and authorized reviewers for accounting and anti-fraud protection.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-base font-bold text-white">4. Contact for Privacy Requests</h3>
          <p className="text-slate-300">
            For account or data inquiries, reach out via the{' '}
            <Link to="/contact" className="font-semibold text-[#7DD3FC] hover:underline">
              Contact Us
            </Link>{' '}
            page or open a ticket in{' '}
            <Link to="/support" className="font-semibold text-[#7DD3FC] hover:underline">
              Support
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
};
