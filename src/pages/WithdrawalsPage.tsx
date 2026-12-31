import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  History,
  Landmark,
  Lock,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { activePayoutProvider } from '../services/payoutProvider';
import {
  createDemoWithdrawalRequest,
  getDemoWithdrawalConfig,
  getUserTodayDemoTotal,
  listUserDemoWithdrawalRequests,
  subscribeDemoWithdrawalUpdates,
} from '../services/withdrawalDemoService';
import {
  DEMO_DESTINATION_PRESETS,
  DEMO_WITHDRAWAL_STATUSES,
  DEMO_WITHDRAWAL_STATUS_LABELS,
  DemoDestinationPresetId,
  DemoWithdrawalConfig,
  DemoWithdrawalRequest,
  DemoWithdrawalStatus,
} from '../types/withdrawalDemo';
import { formatRupees, getErrorMessage } from '../utils/format';
import {
  WithdrawalStatusIndicator,
  formatIsoTimestamp,
} from '../components/wallet/WithdrawalStatusBadge';

function createSubmissionKey(): string {
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const WithdrawalsPage: React.FC = () => {
  const { firebaseUser, profile, wallet } = useAuth();
  const { showToast } = useToast();

  const [config, setConfig] = useState<DemoWithdrawalConfig>(() => getDemoWithdrawalConfig());
  const [requests, setRequests] = useState<DemoWithdrawalRequest[]>(() =>
    firebaseUser?.uid ? listUserDemoWithdrawalRequests(firebaseUser.uid) : []
  );
  const [statusFilter, setStatusFilter] = useState<'all' | DemoWithdrawalStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [amountInput, setAmountInput] = useState<string>(() =>
    String(getDemoWithdrawalConfig().minAmount)
  );
  const [destinationId, setDestinationId] = useState<DemoDestinationPresetId>('demo_upi_primary');
  const [submissionKey, setSubmissionKey] = useState<string>(() => createSubmissionKey());
  const [submitting, setSubmitting] = useState(false);

  const payoutCaps = useMemo(() => activePayoutProvider.getCapabilities(), []);

  useEffect(() => {
    const sync = () => {
      setConfig(getDemoWithdrawalConfig());
      if (firebaseUser?.uid) {
        setRequests(listUserDemoWithdrawalRequests(firebaseUser.uid));
      } else {
        setRequests([]);
      }
    };
    sync();
    return subscribeDemoWithdrawalUpdates(sync);
  }, [firebaseUser?.uid]);

  useEffect(() => {
    const parsed = Math.trunc(Number(amountInput) || 0);
    if (parsed < config.minAmount) {
      setAmountInput(String(config.minAmount));
    } else if (parsed > config.maxAmount) {
      setAmountInput(String(config.maxAmount));
    }
  }, [config.minAmount, config.maxAmount]);

  const quickPresets = useMemo(() => {
    const candidates = [config.minAmount, 500, 1000, 2500, 5000, config.maxAmount];
    return Array.from(
      new Set(candidates.filter((v) => v >= config.minAmount && v <= config.maxAmount))
    )
      .sort((a, b) => a - b)
      .slice(0, 4);
  }, [config.minAmount, config.maxAmount]);

  const filteredRequests = useMemo(
    () =>
      statusFilter === 'all'
        ? requests
        : requests.filter((req) => req.status === statusFilter),
    [requests, statusFilter]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | DemoWithdrawalStatus, number> = {
      all: requests.length,
      pending: 0,
      under_review: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const req of requests) {
      counts[req.status] += 1;
    }
    return counts;
  }, [requests]);

  if (!firebaseUser) return null;

  const availableBalance = wallet?.availablePoints ?? 0;
  const numericAmount = Math.trunc(Number(amountInput) || 0);
  const todayDemoTotal = getUserTodayDemoTotal(firebaseUser.uid);
  const remainingDailyLimit = Math.max(0, config.dailyLimit - todayDemoTotal);
  const amountInRange = numericAmount >= config.minAmount && numericAmount <= config.maxAmount;
  const exceedsDailyLimit = numericAmount > remainingDailyLimit;

  const handleSubmitDemo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!config.availabilityEnabled) {
      showToast('Demo withdrawal requests are currently paused.', 'error');
      return;
    }
    if (!amountInRange) {
      showToast(
        `Enter an amount between ${formatRupees(config.minAmount)} and ${formatRupees(config.maxAmount)}.`,
        'error'
      );
      return;
    }
    if (exceedsDailyLimit) {
      showToast(
        `Daily demo limit reached. Remaining today: ${formatRupees(remainingDailyLimit)}.`,
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = createDemoWithdrawalRequest({
        userId: firebaseUser.uid,
        username: profile?.username || 'player',
        amount: numericAmount,
        destinationPresetId: destinationId,
        idempotencyKey: submissionKey,
      });
      setSubmissionKey(createSubmissionKey());
      setExpandedId(created.requestId);
      setStatusFilter('all');
      showToast(
        `SIMULATED request ${created.requestId} created. No real funds were moved.`,
        'success'
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not create demo withdrawal request.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative overflow-hidden bg-[#070C17] text-slate-100 rounded-2xl border border-[#38BDF8]/20 p-4 sm:p-6 lg:p-8 space-y-6 shadow-[0_24px_64px_-20px_rgba(7,12,23,0.75)]">
      {/* Subtle Blue / Sky Blue / Dark Red Top Signature Line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#991B1B]"
      />
      {/* Soft Atmospheric Corner Accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#2563EB]/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 right-12 w-64 h-64 rounded-full bg-[#38BDF8]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#991B1B]/22 blur-3xl"
      />

      {/* Header Row */}
      <header className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#38BDF8]/15">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link
              to="/wallet"
              className="inline-flex items-center gap-1 text-[#7DD3FC] hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Wallet
            </Link>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="inline-flex items-center gap-1 text-[#F87171] font-semibold whitespace-nowrap">
              <FlaskConical className="w-3.5 h-3.5" />
              SIMULATED DEMO MODE
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Withdrawals
          </h2>
          <p className="text-xs sm:text-sm text-slate-300/80 max-w-2xl leading-relaxed">
            Preview the withdrawal workflow safely. Demo requests are stored locally for UI review only and never deduct real wallet funds or trigger bank transfers.
          </p>
        </div>

        <div className="relative overflow-hidden shrink-0 bg-gradient-to-br from-[#0F1B33] via-[#0D1628] to-[#210D14] border border-[#38BDF8]/25 rounded-xl px-5 py-3.5 min-w-[215px] shadow-[0_12px_30px_-14px_rgba(37,99,235,0.45)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#2563EB] to-[#991B1B]"
          />
          <p className="text-[11px] font-medium text-[#7DD3FC] flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-[#38BDF8]" />
            Available Balance (Read-Only)
          </p>
          <p className="font-mono text-2xl font-bold text-white tabular-nums mt-0.5">
            {formatRupees(availableBalance)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Unchanged by demo requests
          </p>
        </div>
      </header>

      {/* Availability Status Notice */}
      <div
        className={`relative rounded-xl px-4 py-3 border flex items-start gap-3 text-xs sm:text-sm ${
          config.availabilityEnabled
            ? 'bg-gradient-to-r from-[#0E1B33] via-[#0C1526] to-[#1D0C12] border-[#38BDF8]/25 text-slate-200'
            : 'bg-gradient-to-r from-[#2A0B10] to-[#1A080C] border-[#B91C1C]/50 text-rose-100'
        }`}
      >
        {config.availabilityEnabled ? (
          <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" />
        )}
        <div className="space-y-1 min-w-0">
          <p className="font-semibold text-white">
            {config.availabilityEnabled
              ? 'Demo Requests Open · Real Payouts Disabled'
              : 'Demo Requests Temporarily Paused'}
          </p>
          <p className="text-xs text-slate-300/80 leading-relaxed">
            {config.availabilityMessage}
          </p>
        </div>
      </div>

      {/* Main Responsive Split Grid */}
      <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Request Form */}
        <section className="lg:col-span-5 relative overflow-hidden bg-gradient-to-b from-[#0F192D] to-[#0B111E] border border-[#38BDF8]/20 rounded-xl p-5 space-y-5 shadow-[0_16px_38px_-18px_rgba(37,99,235,0.35)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#991B1B]"
          />
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#38BDF8]/15">
            <h3 className="font-display text-lg font-bold text-white">
              Create Demo Request
            </h3>
            <span className="text-[11px] font-mono font-semibold text-[#F87171]">
              SIMULATED
            </span>
          </div>

          <form onSubmit={handleSubmitDemo} className="space-y-5">
            {/* Configurable Limits Summary */}
            <div className="grid grid-cols-3 gap-2 text-center bg-[#070C17] rounded-lg p-3 border border-[#38BDF8]/15">
              <div>
                <p className="text-[11px] text-slate-400">Min</p>
                <p className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums mt-0.5">
                  {formatRupees(config.minAmount)}
                </p>
              </div>
              <div className="border-x border-[#38BDF8]/15">
                <p className="text-[11px] text-slate-400">Max</p>
                <p className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums mt-0.5">
                  {formatRupees(config.maxAmount)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Daily Left</p>
                <p className="font-mono text-xs sm:text-sm font-bold text-[#38BDF8] tabular-nums mt-0.5">
                  {formatRupees(remainingDailyLimit)}
                </p>
              </div>
            </div>

            {/* Amount Input */}
            <div className="space-y-2.5">
              <label
                htmlFor="demo-withdrawal-amount"
                className="block text-xs font-semibold text-[#BAE6FD]"
              >
                Withdrawal Display Amount (INR)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-bold text-[#38BDF8] pointer-events-none">
                  ₹
                </span>
                <input
                  id="demo-withdrawal-amount"
                  type="number"
                  inputMode="numeric"
                  min={config.minAmount}
                  max={config.maxAmount}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full min-h-[48px] bg-[#070C17] border border-[#38BDF8]/25 rounded-lg pl-8 pr-4 py-2.5 font-mono text-xl font-bold text-white tabular-nums focus:outline-none focus:border-[#38BDF8] focus:ring-2 focus:ring-[#2563EB]/35 transition-colors"
                  placeholder={String(config.minAmount)}
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {quickPresets.map((preset) => {
                  const active = numericAmount === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountInput(String(preset))}
                      className={`min-h-[40px] rounded-lg font-mono text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-[#2563EB] to-[#0284C7] border-[#38BDF8]/60 text-white shadow-[0_6px_16px_-6px_rgba(56,189,248,0.65)]'
                          : 'bg-[#070C17] border-[#38BDF8]/15 text-slate-300 hover:border-[#38BDF8]/45 hover:text-[#7DD3FC]'
                      }`}
                    >
                      ₹{preset.toLocaleString('en-IN')}
                    </button>
                  );
                })}
              </div>
              {!amountInRange && amountInput !== '' && (
                <p className="text-xs text-[#F87171]">
                  Amount must be between {formatRupees(config.minAmount)} and {formatRupees(config.maxAmount)}.
                </p>
              )}
              {amountInRange && exceedsDailyLimit && (
                <p className="text-xs text-[#F87171]">
                  Exceeds today&apos;s demo limit ({formatRupees(remainingDailyLimit)} remaining).
                </p>
              )}
            </div>

            {/* Demo-Only Destination Presets (No Real Credentials Collected) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#BAE6FD]">
                  Destination (Demo Placeholder Only)
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Lock className="w-3 h-3 text-[#38BDF8]" />
                  No real details
                </span>
              </div>

              <div className="divide-y divide-[#38BDF8]/10 rounded-lg border border-[#38BDF8]/18 bg-[#070C17] overflow-hidden">
                {DEMO_DESTINATION_PRESETS.map((preset) => {
                  const selected = destinationId === preset.id;
                  const Icon = preset.type === 'demo_upi' ? Smartphone : Landmark;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setDestinationId(preset.id)}
                      className={`w-full text-left px-3.5 py-3 min-h-[52px] flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-gradient-to-r from-[#2563EB]/25 via-[#0EA5E9]/15 to-[#991B1B]/12 text-white'
                          : 'text-slate-300 hover:bg-[#38BDF8]/[0.05]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            selected ? 'text-[#38BDF8]' : 'text-slate-500'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{preset.label}</p>
                          <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                            {preset.maskedValue}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          selected ? 'text-[#7DD3FC]' : 'text-slate-500'
                        }`}
                      >
                        {selected ? 'Selected' : 'Select'}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                This demo phase does not ask for real bank account numbers, IFSC codes, UPI PINs, or passwords.
              </p>
            </div>

            <button
              type="submit"
              disabled={
                submitting || !config.availabilityEnabled || !amountInRange || exceedsDailyLimit
              }
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0284C7] hover:from-[#2563EB] hover:to-[#38BDF8] border border-[#38BDF8]/30 shadow-[0_10px_28px_-10px_rgba(37,99,235,0.75)] disabled:bg-none disabled:bg-slate-800 disabled:border-slate-700 disabled:shadow-none disabled:text-slate-400 text-white text-sm font-semibold transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {!config.availabilityEnabled
                ? 'Demo Requests Paused'
                : submitting
                  ? 'Creating Demo Request...'
                  : `Submit Demo Request · ${formatRupees(amountInRange ? numericAmount : 0)}`}
            </button>

            <p className="text-[11px] text-center text-slate-400">
              {payoutCaps.statusNote}
            </p>
          </form>
        </section>

        {/* Right: Simulated Withdrawal History */}
        <section className="lg:col-span-7 relative overflow-hidden bg-gradient-to-b from-[#0E182B] to-[#0B101C] border border-[#38BDF8]/20 rounded-xl p-5 space-y-4 shadow-[0_16px_38px_-18px_rgba(153,27,27,0.35)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#2563EB] to-[#991B1B]"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#38BDF8]/15">
            <div>
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#38BDF8]" />
                Demo Withdrawal History
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Every entry below is marked SIMULATED and is separate from your real wallet ledger.
              </p>
            </div>
            <span className="font-mono text-xs text-[#7DD3FC] tabular-nums whitespace-nowrap">
              {requests.length} total
            </span>
          </div>

          {/* Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#0284C7] border-[#38BDF8]/50 text-white'
                  : 'bg-[#070C17] border-[#38BDF8]/15 text-slate-300 hover:border-[#38BDF8]/40 hover:text-white'
              }`}
            >
              All ({statusCounts.all})
            </button>
            {DEMO_WITHDRAWAL_STATUSES.map((status) => {
              const isActive = statusFilter === status;
              const isAlert = status === 'failed' || status === 'cancelled';
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                    isActive
                      ? isAlert
                        ? 'bg-gradient-to-r from-[#7F1D1D] to-[#991B1B] border-[#F87171]/40 text-white'
                        : 'bg-gradient-to-r from-[#2563EB] to-[#0284C7] border-[#38BDF8]/50 text-white'
                      : 'bg-[#070C17] border-[#38BDF8]/15 text-slate-300 hover:border-[#38BDF8]/40 hover:text-white'
                  }`}
                >
                  {DEMO_WITHDRAWAL_STATUS_LABELS[status]} ({statusCounts[status]})
                </button>
              );
            })}
          </div>

          {filteredRequests.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2 border border-dashed border-[#38BDF8]/25 rounded-xl bg-[#070C17]">
              <Clock className="w-7 h-7 text-[#38BDF8]/70 mx-auto" />
              <p className="text-sm font-semibold text-white">
                {requests.length === 0
                  ? 'No Demo Requests Yet'
                  : 'No Requests Match This Status'}
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                {requests.length === 0
                  ? 'Submit your first simulated request on the left to inspect status tracking, timestamps, and review notes.'
                  : 'Switch the filter above to view requests in other simulated statuses.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#38BDF8]/10 border border-[#38BDF8]/18 rounded-xl bg-[#070C17] overflow-hidden">
              {filteredRequests.map((req) => {
                const isExpanded = expandedId === req.requestId;
                return (
                  <article key={req.requestId} className="p-4 space-y-3 hover:bg-[#38BDF8]/[0.03] transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-mono font-bold text-white">
                            {req.requestId}
                          </span>
                          <span aria-hidden="true" className="text-slate-600">·</span>
                          <span className="font-mono text-[11px] font-semibold text-[#F87171]">
                            SIMULATED
                          </span>
                        </div>
                        <p className="text-xs text-slate-300/80 truncate">
                          {req.destinationLabel} · <span className="font-mono text-[#7DD3FC]/90">{req.destinationMasked}</span>
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                          Created {formatIsoTimestamp(req.createdAt)} · User {req.userId.slice(0, 12)}
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {formatRupees(req.displayAmount)}
                        </p>
                        <WithdrawalStatusIndicator status={req.status} />
                      </div>
                    </div>

                    {req.adminNote && (
                      <p className="text-xs text-slate-200 bg-[#0E1626] rounded-lg px-3 py-2 border border-[#38BDF8]/15">
                        <span className="text-[#7DD3FC] font-medium">Review note: </span>
                        {req.adminNote}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        Updated {formatIsoTimestamp(req.updatedAt)}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : req.requestId)
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>{isExpanded ? 'Hide Details' : 'Status History'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="pt-3 border-t border-[#38BDF8]/12 space-y-2 text-xs">
                        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#7DD3FC]/80">
                          <span>Request ID: {req.requestId}</span>
                          <span>User ID: {req.userId}</span>
                          <span className="text-[#F87171]/90">Provider Ref: None (Demo)</span>
                        </div>
                        <ol className="space-y-2 pt-1">
                          {req.statusHistory.map((evt) => (
                            <li
                              key={evt.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] bg-[#0E1626] rounded-lg px-3 py-2 border border-[#38BDF8]/12"
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-semibold text-white">
                                  {evt.fromStatus === 'created'
                                    ? 'Created'
                                    : DEMO_WITHDRAWAL_STATUS_LABELS[evt.fromStatus]}{' '}
                                  → {DEMO_WITHDRAWAL_STATUS_LABELS[evt.toStatus]}
                                </span>
                                <span className="text-slate-400"> · {evt.note}</span>
                              </div>
                              <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                {formatIsoTimestamp(evt.timestamp)}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
