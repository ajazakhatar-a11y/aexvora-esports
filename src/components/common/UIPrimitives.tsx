import React, { useEffect, useState } from 'react';
import { ShieldAlert, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../assets/media';
import { formatTimestamp } from '../../utils/format';

export const ImageWithFallback: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}> = ({ src, alt, className = '', fallbackTitle }) => {
  const resolvedSrc = resolveAssetUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  if (!resolvedSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F1D35] via-[#2563EB] to-[#7C3AED] text-white ${className}`}
        role="img"
        aria-label={alt}
      >
        <Trophy className="w-6 h-6 text-[#7DD3FC] mb-1.5" />
        {fallbackTitle && (
          <span className="text-xs font-semibold px-3 text-center truncate max-w-full text-white">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="cz-glass rounded-2xl p-8 text-center space-y-3 overflow-hidden relative">
    <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
    <h3 className="font-display text-xl font-bold text-[#102A43]">{title}</h3>
    <p className="text-sm text-[#4A607A] max-w-md mx-auto leading-relaxed">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const SkeletonCards: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="cz-glass rounded-2xl overflow-hidden animate-pulse"
      >
        <div className="h-28 sm:h-32 bg-gradient-to-r from-[#2563EB]/20 via-[#4F46E5]/18 to-[#7C3AED]/20" />
        <div className="p-5 space-y-3">
          <div className="h-5 w-2/3 bg-[#2563EB]/12 rounded" />
          <div className="h-4 w-1/2 bg-[#4F46E5]/12 rounded" />
          <div className="h-9 w-full bg-gradient-to-r from-[#2563EB]/18 to-[#7C3AED]/18 rounded-xl mt-4" />
        </div>
      </div>
    ))}
  </div>
);

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="cz-glass rounded-2xl divide-y divide-[#102A43]/10 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
        <div className="h-4 w-1/3 bg-[#2563EB]/15 rounded" />
        <div className="h-4 w-1/4 bg-[#4F46E5]/15 rounded" />
      </div>
    ))}
  </div>
);

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.toLowerCase();
  let color = 'text-[#4A607A]';
  if (
    [
      'registration_open',
      'active',
      'verified',
      'published',
      'resolved',
      'confirmed',
      'approved',
      'paid',
      'success',
      'clear',
      'reviewed',
    ].includes(normalized)
  ) {
    color = 'text-emerald-700';
  } else if (
    [
      'live',
      'in_progress',
      'under_review',
      'pending',
      'requested',
      'processing',
      'correction_requested',
      'created',
      'payment_submitted',
      'verification_pending',
      'unpublished',
    ].includes(normalized)
  ) {
    color = 'text-amber-700';
  } else if (
    [
      'cancelled',
      'suspended',
      'disputed',
      'rejected',
      'failed',
      'expired',
      'reversed',
      'refunded',
      'full',
      'flagged',
    ].includes(normalized)
  ) {
    color = 'text-rose-600';
  }

  const label = normalized.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span className={`text-xs font-bold tracking-wide whitespace-nowrap ${color}`}>
      {label}
    </span>
  );
};

export const VerificationBanner: React.FC<{
  onResend: () => Promise<void>;
  onRefresh: () => Promise<void>;
}> = ({ onResend, onRefresh }) => {
  const [busy, setBusy] = useState(false);

  return (
    <div className="bg-amber-50/90 backdrop-blur-md border border-amber-300/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_8px_24px_-12px_rgba(217,119,6,0.2)]">
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-[#0F1D35]">Email Verification Required</p>
          <p className="text-xs text-[#475569] mt-0.5">
            Verify your email address to join tournaments, form teams, submit match results, or file support tickets.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onResend();
            } finally {
              setBusy(false);
            }
          }}
          className="px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-amber-300 text-[#0F1D35] hover:bg-amber-50 transition-colors whitespace-nowrap cursor-pointer"
        >
          Resend Email
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onRefresh();
            } finally {
              setBusy(false);
            }
          }}
          className="px-3 py-2 rounded-xl text-xs font-bold cz-grad-brand text-white hover:opacity-95 transition-all whitespace-nowrap cursor-pointer shadow-sm"
        >
          I Verified
        </button>
      </div>
    </div>
  );
};

export const DisclaimerFooter: React.FC = () => (
  <footer className="mt-10 pt-5 pb-28 lg:pb-8 text-xs text-[#4A607A] space-y-4">
    <div className="h-[2px] w-full rounded-full cz-rainbow-bar opacity-50" />
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p className="font-medium text-[#102A43]/80">
        CLUTCHZONE · Independent Free Fire community tournament platform.
      </p>
      <div className="flex flex-wrap items-center gap-4 shrink-0">
        <Link to="/contact" className="hover:text-[#2563EB] font-semibold transition-colors">
          Contact Us
        </Link>
        <Link to="/terms" className="hover:text-[#4F46E5] font-semibold transition-colors">
          Terms
        </Link>
        <Link to="/privacy" className="hover:text-[#7C3AED] font-semibold transition-colors">
          Privacy
        </Link>
        <span className="font-mono text-[11px] text-[#4A607A]">
          {formatTimestamp(new Date())}
        </span>
      </div>
    </div>
  </footer>
);
