import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';

export const TermsPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="cz-hero-navy relative overflow-hidden rounded-2xl p-6 text-white space-y-2">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <Link
          to="/signup"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </Link>
        <div className="flex items-center gap-2.5 pt-1">
          <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 backdrop-blur-sm flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-[#7DD3FC]" />
          </div>
          <h2 className="font-display text-3xl font-extrabold text-white">
            Terms and Conditions
          </h2>
        </div>
        <p className="text-xs text-sky-100/85">CLUTCHZONE Competitive Esports Platform</p>
      </div>

      <section className="cz-glass relative overflow-hidden rounded-2xl p-6 shadow-sm space-y-5 text-sm text-[#1E3A5F] leading-relaxed">
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">1. Account Eligibility & Security</h3>
          <p className="text-[#5A7184]">
            Players are responsible for keeping their CLUTCHZONE login credentials confidential. Never share your Free Fire account password with anyone. CLUTCHZONE only asks for your public in-game name (IGN) and numeric UID for match verification.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">2. Fair Play & Anti-Cheat</h3>
          <p className="text-[#5A7184]">
            All participants must follow tournament-specific rules, slot schedules, and map restrictions. Cheating, hacks, scripts, unauthorized emulators, teaming in solo matches, or submitting doctored scorecards results in disqualification and account suspension.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">3. Wallet, Kill Rewards & Withdrawals</h3>
          <p className="text-[#5A7184]">
            Wallet top-ups and withdrawal requests are reviewed manually against bank settlement records before approval or reversal. Per-kill rewards are calculated from verified match results and credited by authorized admins before withdrawal.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">4. Match Disputes & Admin Decisions</h3>
          <p className="text-[#5A7184]">
            Disputes regarding placements or kills must be filed through the in-app Support section with valid scorecard evidence. Administrative decisions following review are recorded in the platform audit trail.
          </p>
        </div>

        <div className="pt-2 border-t border-[#DCE9F8] text-xs text-[#5A7184]">
          Questions about these terms? Visit our{' '}
          <Link to="/contact" className="font-semibold text-[#168BFF] hover:underline">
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
      <div className="cz-hero-navy relative overflow-hidden rounded-2xl p-6 text-white space-y-2">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <Link
          to="/signup"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </Link>
        <div className="flex items-center gap-2.5 pt-1">
          <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 backdrop-blur-sm flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#7DD3FC]" />
          </div>
          <h2 className="font-display text-3xl font-extrabold text-white">
            Privacy Policy
          </h2>
        </div>
        <p className="text-xs text-sky-100/85">CLUTCHZONE Competitive Esports Platform</p>
      </div>

      <section className="cz-glass relative overflow-hidden rounded-2xl p-6 shadow-sm space-y-5 text-sm text-[#1E3A5F] leading-relaxed">
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">1. Information We Collect</h3>
          <p className="text-[#5A7184]">
            We store only the details needed to operate player accounts and tournaments: your name, username, optional phone number or email, Free Fire IGN/UID, match participation history, and wallet transaction records.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">2. Private vs. Public Data</h3>
          <p className="text-[#5A7184]">
            Your email address, phone number, and personal account details are stored in protected private records accessible only to you and authorized administrators. Public leaderboards and profiles show only competitive fields such as username, stats, and in-game details.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">3. Payment Proof & Verification</h3>
          <p className="text-[#5A7184]">
            Screenshots and UTR references submitted for deposit or withdrawal verification are restricted to the submitting player and Super Admin reviewers for accounting and anti-fraud checks.
          </p>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-bold text-[#102A43]">4. Contact for Privacy Requests</h3>
          <p className="text-[#5A7184]">
            For account or data inquiries, reach out via the{' '}
            <Link to="/contact" className="font-semibold text-[#168BFF] hover:underline">
              Contact Us
            </Link>{' '}
            page or open a ticket in{' '}
            <Link to="/support" className="font-semibold text-[#168BFF] hover:underline">
              Support
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
};
