import React, { useEffect, useState } from 'react';
import { ShieldAlert, Trophy } from 'lucide-react';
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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1A1D24] to-[#0B0C0E] border border-white/10 text-[#8E95A5] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Trophy className="w-6 h-6 text-[#A3FF12]/60 mb-1.5" />
        {fallbackTitle && (
          <span className="text-xs font-medium px-3 text-center truncate max-w-full">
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
  <div className="bg-[#13151A] border border-white/8 rounded-xl p-8 text-center space-y-3">
    <h3 className="font-display text-xl font-bold text-[#F5F7FA]">{title}</h3>
    <p className="text-sm text-[#8E95A5] max-w-md mx-auto leading-relaxed">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const SkeletonCards: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="bg-[#13151A] border border-white/8 rounded-xl overflow-hidden animate-pulse"
      >
        <div className="h-28 sm:h-32 bg-[#1A1D24]" />
        <div className="p-5 space-y-3">
          <div className="h-5 w-2/3 bg-[#1A1D24] rounded" />
          <div className="h-4 w-1/2 bg-[#1A1D24] rounded" />
          <div className="h-9 w-full bg-[#1A1D24] rounded mt-4" />
        </div>
      </div>
    ))}
  </div>
);

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
        <div className="h-4 w-1/3 bg-[#1A1D24] rounded" />
        <div className="h-4 w-1/4 bg-[#1A1D24] rounded" />
      </div>
    ))}
  </div>
);

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.toLowerCase();
  let color = 'text-[#8E95A5]';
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
    color = 'text-[#A3FF12]';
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
    color = 'text-amber-400';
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
    color = 'text-rose-400';
  }

  const label = normalized.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span className={`text-xs font-semibold tracking-wide whitespace-nowrap ${color}`}>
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
    <div className="bg-[#1A1D24] border border-amber-500/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-[#F5F7FA]">Email Verification Required</p>
          <p className="text-xs text-[#8E95A5] mt-0.5">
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
          className="px-3 py-2 rounded-lg text-xs font-medium bg-[#13151A] border border-white/10 text-[#F5F7FA] hover:bg-[#252932] transition-colors whitespace-nowrap cursor-pointer"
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
          className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#A3FF12] text-[#0B0C0E] hover:bg-[#B8FF47] transition-colors whitespace-nowrap cursor-pointer"
        >
          I Verified
        </button>
      </div>
    </div>
  );
};

export const DisclaimerFooter: React.FC = () => (
  <footer className="border-t border-white/8 mt-10 pt-5 pb-28 lg:pb-8 text-xs text-[#8E95A5] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
    <p>
      CLUTCHZONE · Independent Free Fire community tournament platform.
    </p>
    <p className="font-mono text-[11px] text-[#8E95A5] shrink-0">
      {formatTimestamp(new Date())}
    </p>
  </footer>
);
