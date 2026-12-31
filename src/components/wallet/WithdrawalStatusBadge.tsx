import React from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Loader2,
  SearchCheck,
  XCircle,
} from 'lucide-react';
import {
  DEMO_WITHDRAWAL_STATUS_LABELS,
  DemoWithdrawalStatus,
} from '../../types/withdrawalDemo';

const STATUS_STYLE_MAP: Record<
  DemoWithdrawalStatus,
  { text: string; icon: React.FC<{ className?: string }> }
> = {
  pending: {
    text: 'text-[#7DD3FC]',
    icon: Clock,
  },
  under_review: {
    text: 'text-[#38BDF8]',
    icon: SearchCheck,
  },
  processing: {
    text: 'text-[#60A5FA]',
    icon: Loader2,
  },
  completed: {
    text: 'text-emerald-400',
    icon: CheckCircle2,
  },
  failed: {
    text: 'text-[#F87171]',
    icon: XCircle,
  },
  cancelled: {
    text: 'text-rose-300/80',
    icon: Ban,
  },
};

export const WithdrawalStatusIndicator: React.FC<{
  status: DemoWithdrawalStatus;
}> = ({ status }) => {
  const cfg = STATUS_STYLE_MAP[status];
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${cfg.text}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{DEMO_WITHDRAWAL_STATUS_LABELS[status]}</span>
    </span>
  );
};

export const formatIsoTimestamp = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};
