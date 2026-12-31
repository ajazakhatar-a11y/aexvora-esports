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
        className={`flex flex-col items-center justify-center bg-slate-900 text-white ${className}`}
        role="img"
        aria-label={alt}
      >
        <Trophy className="w-6 h-6 text-slate-400 mb-1.5" />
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
  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2.5">
    <h3 className="font-display text-lg font-bold text-slate-900">{title}</h3>
    <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const SkeletonCards: React.FC<{ count?: number }> = ({ count = 3 }) => (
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

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 animate-pulse">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="px-4 py-4 flex items-center justify-between gap-4">
        <div className="h-4 w-1/3 bg-slate-200/80 rounded" />
        <div className="h-4 w-1/4 bg-slate-100 rounded" />
      </div>
    ))}
  </div>
);

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const normalized = status.toLowerCase();
  let color = 'text-slate-600';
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
    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-slate-900">Email Verification Required</p>
          <p className="text-xs text-slate-600 mt-0.5">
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
          className="px-3 py-2 rounded-lg text-xs font-medium bg-white border border-amber-300 text-slate-900 hover:bg-amber-50 transition-colors whitespace-nowrap cursor-pointer"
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
          className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap cursor-pointer"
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
      className={`relative bg-slate-100/90 border border-slate-200/90 rounded-xl p-1 ${
        fullWidth ? 'grid' : 'inline-grid'
      } ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Gliding active thumb */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-lg bg-white border border-slate-200/60 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                ? 'text-slate-900'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`text-[11px] font-mono font-semibold tabular-nums transition-colors duration-200 ${
                  isActive ? 'text-[#2563EB]' : 'text-slate-400'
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
  ariaLabel?: string;
}> = ({ percent, tone = 'primary', size = 'sm', ariaLabel }) => {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const fillClass =
    tone === 'danger'
      ? 'bg-gradient-to-r from-rose-500 to-rose-600'
      : tone === 'warning'
        ? 'bg-gradient-to-r from-amber-500 to-orange-500'
        : tone === 'success'
          ? 'bg-gradient-to-r from-emerald-500 to-emerald-600'
          : 'bg-gradient-to-r from-[#2563EB] to-[#3B82F6]';

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      className={`w-full rounded-full bg-slate-200/75 overflow-hidden shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)] ${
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

export const DisclaimerFooter: React.FC = () => (
  <footer className="mt-10 pt-5 pb-4 lg:pb-8 border-t border-slate-200 text-xs text-slate-500">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <p>CLUTCHZONE · Independent Free Fire community tournament platform.</p>
      <div className="flex flex-wrap items-center gap-4 shrink-0">
        <Link to="/contact" className="hover:text-slate-900 font-medium transition-colors">
          Contact Us
        </Link>
        <Link to="/terms" className="hover:text-slate-900 font-medium transition-colors">
          Terms
        </Link>
        <Link to="/privacy" className="hover:text-slate-900 font-medium transition-colors">
          Privacy
        </Link>
      </div>
    </div>
  </footer>
);
