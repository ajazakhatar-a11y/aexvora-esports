import React, { useEffect, useState } from 'react';
import { ShieldAlert, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../../assets/media';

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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0F1E3A] via-[#0B1427] to-[#230C14] text-white ${className}`}
        role="img"
        aria-label={alt}
      >
        <Trophy className="w-6 h-6 text-[#38BDF8] mb-1.5" />
        {fallbackTitle && (
          <span className="text-xs font-medium px-3 text-center truncate max-w-full text-slate-200">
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
  <div className="relative overflow-hidden cz-glow-card rounded-2xl p-8 text-center space-y-2.5">
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
    <h3 className="font-display text-lg font-bold text-white">{title}</h3>
    <p className="text-sm text-slate-300/80 max-w-md mx-auto leading-relaxed">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const SkeletonCards: React.FC<{ count?: number; variant?: 'light' | 'dark' }> = ({
  count = 3,
  variant = 'light',
}) => {
  if (variant === 'dark') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="cz-glow-card rounded-2xl overflow-hidden animate-pulse"
          >
            <div className="h-32 bg-[#11203A]" />
            <div className="p-4 space-y-3">
              <div className="h-5 w-2/3 bg-[#172B4D] rounded" />
              <div className="h-4 w-1/2 bg-[#10203A] rounded" />
              <div className="h-10 w-full bg-[#10203A] rounded-lg mt-3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
        >
          <div className="h-32 bg-slate-200/70" />
          <div className="p-4 space-y-3">
            <div className="h-5 w-2/3 bg-slate-200/80 rounded" />
            <div className="h-4 w-1/2 bg-slate-100 rounded" />
            <div className="h-10 w-full bg-slate-100 rounded-lg mt-3" />
          </div>
        </div>
      ))}
    </div>
  );
};

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="cz-glow-card rounded-2xl divide-y divide-[#38BDF8]/10 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="px-4 py-4 flex items-center justify-between gap-4">
        <div className="h-4 w-1/3 bg-[#172B4D] rounded" />
        <div className="h-4 w-1/4 bg-[#10203A] rounded" />
      </div>
    ))}
  </div>
);

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.toLowerCase();
  let color = 'text-slate-300';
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
    color = 'text-[#7DD3FC]';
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
    color = 'text-amber-300';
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
    color = 'text-[#F87171]';
  }

  const label = normalized.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>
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
    <div className="relative overflow-hidden cz-glow-card-red rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line-red" />
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#F87171] shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-white">Email Verification Required</p>
          <p className="text-xs text-slate-300/85 mt-0.5">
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
          className="px-3 py-2 rounded-lg text-xs font-medium bg-[#0B152B] border border-[#F87171]/35 text-rose-100 hover:bg-[#1E0E18] transition-colors whitespace-nowrap cursor-pointer"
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
          className="px-3 py-2 rounded-lg text-xs font-semibold cz-glow-btn transition-all whitespace-nowrap cursor-pointer"
        >
          I Verified
        </button>
      </div>
    </div>
  );
};

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function SmoothSegmentedBar<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = true,
  className = '',
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  className?: string;
}) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value)
  );
  const count = Math.max(1, options.length);

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative bg-[#080F20] border border-[#38BDF8]/20 rounded-xl p-1 shadow-[inset_0_1px_0_rgba(125,211,252,0.06)] ${
        fullWidth ? 'grid' : 'inline-grid'
      } ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Gliding active glowing thumb */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-gradient-to-r from-[#1D4ED8] via-[#0369A1] to-[#0284C7] border border-[#38BDF8]/45 shadow-[0_6px_20px_-6px_rgba(56,189,248,0.65)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          width: `calc((100% - 0.5rem) / ${count})`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />

      {options.map((tab) => {
        const isActive = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold tracking-[-0.01em] transition-colors duration-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap active:scale-[0.98] ${
              isActive
                ? 'text-white'
                : 'text-slate-400 hover:text-[#BAE6FD]'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`text-[11px] font-mono font-semibold tabular-nums transition-colors duration-200 ${
                  isActive ? 'text-[#E0F2FE]' : 'text-[#38BDF8]/70'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const SmoothProgressBar: React.FC<{
  percent: number;
  tone?: 'primary' | 'warning' | 'danger' | 'success';
  size?: 'sm' | 'md';
  variant?: 'light' | 'dark';
  ariaLabel?: string;
}> = ({ percent, tone = 'primary', size = 'sm', variant = 'dark', ariaLabel }) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const fillClass =
    tone === 'danger'
      ? 'bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#F87171]'
      : tone === 'warning'
        ? 'bg-gradient-to-r from-[#991B1B] via-[#D97706] to-[#F59E0B]'
        : tone === 'success'
          ? 'bg-gradient-to-r from-[#0369A1] via-[#0EA5E9] to-[#7DD3FC]'
          : 'bg-gradient-to-r from-[#1D4ED8] via-[#0EA5E9] to-[#38BDF8]';

  const trackClass =
    variant === 'light'
      ? 'bg-slate-200/75 shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]'
      : 'bg-[#081226] border border-[#38BDF8]/15 shadow-[inset_0_1px_2px_rgba(2,6,23,0.65)]';

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      className={`w-full rounded-full overflow-hidden ${trackClass} ${
        size === 'md' ? 'h-2.5' : 'h-2'
      }`}
    >
      <div
        className={`h-full rounded-full cz-bar-fill ${fillClass}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};

export const DisclaimerFooter: React.FC<{ variant?: 'light' | 'dark' }> = ({
  variant = 'dark',
}) => (
  <footer
    className={`mt-10 pt-5 pb-4 lg:pb-8 border-t text-xs ${
      variant === 'light'
        ? 'border-slate-200 text-slate-500'
        : 'border-[#38BDF8]/15 text-slate-400'
    }`}
  >
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p>CLUTCHZONE · Independent Free Fire community tournament platform.</p>
      <div className="flex flex-wrap items-center gap-4 shrink-0">
        <Link
          to="/contact"
          className={`font-medium transition-colors ${
            variant === 'light' ? 'hover:text-slate-900' : 'hover:text-[#7DD3FC]'
          }`}
        >
          Contact Us
        </Link>
        <Link
          to="/terms"
          className={`font-medium transition-colors ${
            variant === 'light' ? 'hover:text-slate-900' : 'hover:text-[#7DD3FC]'
          }`}
        >
          Terms
        </Link>
        <Link
          to="/privacy"
          className={`font-medium transition-colors ${
            variant === 'light' ? 'hover:text-slate-900' : 'hover:text-[#7DD3FC]'
          }`}
        >
          Privacy
        </Link>
      </div>
    </div>
  </footer>
);
