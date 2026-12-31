import React, { useEffect, useMemo, useState } from 'react';
import {
  Database,
  FlaskConical,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { activePayoutProvider } from '../../services/payoutProvider';
import {
  adminUpdateDemoWithdrawalStatus,
  getDemoWithdrawalConfig,
  listAllDemoWithdrawalRequests,
  loadSampleDemoWithdrawalRequests,
  saveDemoWithdrawalConfig,
  subscribeDemoWithdrawalUpdates,
} from '../../services/withdrawalDemoService';
import {
  DEMO_WITHDRAWAL_STATUSES,
  DEMO_WITHDRAWAL_STATUS_LABELS,
  DemoWithdrawalConfig,
  DemoWithdrawalRequest,
  DemoWithdrawalStatus,
} from '../../types/withdrawalDemo';
import { formatRupees, getErrorMessage } from '../../utils/format';
import {
  WithdrawalStatusIndicator,
  formatIsoTimestamp,
} from '../wallet/WithdrawalStatusBadge';

export const AdminWithdrawalsTab: React.FC = () => {
  const { profile, isSuperAdmin } = useAuth();
  const { showToast } = useToast();

  const [requests, setRequests] = useState<DemoWithdrawalRequest[]>(() =>
    listAllDemoWithdrawalRequests()
  );
  const [config, setConfig] = useState<DemoWithdrawalConfig>(() => getDemoWithdrawalConfig());
  const [statusFilter, setStatusFilter] = useState<'all' | DemoWithdrawalStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adminNoteDraft, setAdminNoteDraft] = useState('');

  // Config drafts
  const [minDraft, setMinDraft] = useState<number>(config.minAmount);
  const [maxDraft, setMaxDraft] = useState<number>(config.maxAmount);
  const [dailyDraft, setDailyDraft] = useState<number>(config.dailyLimit);
  const [enabledDraft, setEnabledDraft] = useState<boolean>(config.availabilityEnabled);
  const [messageDraft, setMessageDraft] = useState<string>(config.availabilityMessage);

  const payoutCaps = useMemo(() => activePayoutProvider.getCapabilities(), []);

  useEffect(() => {
    const sync = () => {
      const nextList = listAllDemoWithdrawalRequests();
      const nextCfg = getDemoWithdrawalConfig();
      setRequests(nextList);
      setConfig(nextCfg);
    };
    sync();
    return subscribeDemoWithdrawalUpdates(sync);
  }, []);

  useEffect(() => {
    setMinDraft(config.minAmount);
    setMaxDraft(config.maxAmount);
    setDailyDraft(config.dailyLimit);
    setEnabledDraft(config.availabilityEnabled);
    setMessageDraft(config.availabilityMessage);
  }, [config]);

  const counts = useMemo(() => {
    const map: Record<'all' | DemoWithdrawalStatus, number> = {
      all: requests.length,
      pending: 0,
      under_review: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const r of requests) {
      map[r.status] += 1;
    }
    return map;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) return false;
      if (!q) return true;
      return (
        req.requestId.toLowerCase().includes(q) ||
        req.userId.toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, searchQuery]);

  const selectedRequest = useMemo(() => {
    if (!selectedId) return filteredRequests[0] || null;
    return (
      filteredRequests.find((r) => r.requestId === selectedId) ||
      requests.find((r) => r.requestId === selectedId) ||
      null
    );
  }, [filteredRequests, requests, selectedId]);

  useEffect(() => {
    if (selectedRequest) {
      setAdminNoteDraft(selectedRequest.adminNote);
    } else {
      setAdminNoteDraft('');
    }
  }, [selectedRequest?.requestId, selectedRequest?.updatedAt]);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      saveDemoWithdrawalConfig({
        minAmount: minDraft,
        maxAmount: maxDraft,
        dailyLimit: dailyDraft,
        availabilityEnabled: enabledDraft,
        availabilityMessage: messageDraft,
        updatedBy: profile?.uid || 'admin',
      });
      showToast('Demo withdrawal limits updated.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save demo limits.'), 'error');
    }
  };

  const handleStatusUpdate = (nextStatus: DemoWithdrawalStatus) => {
    if (!selectedRequest || !profile) return;
    try {
      adminUpdateDemoWithdrawalStatus({
        requestId: selectedRequest.requestId,
        nextStatus,
        adminNote: adminNoteDraft,
        actorId: profile.uid,
        actorRole: isSuperAdmin ? 'super_admin' : 'admin',
      });
      showToast(
        `SIMULATED status set to ${DEMO_WITHDRAWAL_STATUS_LABELS[nextStatus]} for ${selectedRequest.requestId}.`,
        'success'
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not update demo request status.'), 'error');
    }
  };

  const handleLoadSamples = () => {
    const added = loadSampleDemoWithdrawalRequests(profile?.uid || 'admin');
    if (added === 0) {
      showToast('Sample demo requests are already loaded.', 'info');
    } else {
      showToast(`Loaded ${added} sample SIMULATED demo requests.`, 'success');
    }
  };

  return (
    <div className="relative overflow-hidden bg-[#070C17] text-slate-100 rounded-2xl border border-[#38BDF8]/20 p-4 sm:p-6 space-y-6 shadow-[0_24px_64px_-20px_rgba(7,12,23,0.75)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#991B1B]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#2563EB]/16 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#991B1B]/22 blur-3xl"
      />

      {/* Header */}
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#38BDF8]/15">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87171]">
            <FlaskConical className="w-3.5 h-3.5" />
            SIMULATED WORKFLOW CONSOLE · NO REAL PAYOUTS
          </p>
          <h3 className="font-display text-2xl font-bold text-white">
            Withdrawal Management (Demo)
          </h3>
          <p className="text-xs text-slate-300/80">
            Review simulated withdrawal requests, test status transitions, manage notes, and configure demo limits. No action here sends real money.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSamples}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-r from-[#0F1B33] to-[#1E0C12] hover:from-[#162749] hover:to-[#2B1018] border border-[#38BDF8]/25 text-xs font-semibold text-white transition-all cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Database className="w-3.5 h-3.5 text-[#38BDF8]" />
          Load Sample Demo Requests
        </button>
      </div>

      {/* Filter Tabs & Search */}
      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              statusFilter === 'all'
                ? 'bg-gradient-to-r from-[#2563EB] to-[#0284C7] border-[#38BDF8]/50 text-white'
                : 'bg-[#0E1626] border-[#38BDF8]/15 text-slate-300 hover:border-[#38BDF8]/40 hover:text-white'
            }`}
          >
            All ({counts.all})
          </button>
          {DEMO_WITHDRAWAL_STATUSES.map((status) => {
            const isActive = statusFilter === status;
            const isAlert = status === 'failed' || status === 'cancelled';
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  isActive
                    ? isAlert
                      ? 'bg-gradient-to-r from-[#7F1D1D] to-[#991B1B] border-[#F87171]/45 text-white'
                      : 'bg-gradient-to-r from-[#2563EB] to-[#0284C7] border-[#38BDF8]/50 text-white'
                    : 'bg-[#0E1626] border-[#38BDF8]/15 text-slate-300 hover:border-[#38BDF8]/40 hover:text-white'
                }`}
              >
                {DEMO_WITHDRAWAL_STATUS_LABELS[status]} ({counts[status]})
              </button>
            );
          })}
        </div>

        <div className="relative lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-[#38BDF8]/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search request ID or user ID..."
            className="w-full min-h-[40px] bg-[#0E1626] border border-[#38BDF8]/20 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
          />
        </div>
      </div>

      {/* Queue + Details Split */}
      <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Queue List */}
        <div className="lg:col-span-5 bg-[#0E1626] border border-[#38BDF8]/20 rounded-xl overflow-hidden">
          {filteredRequests.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <RefreshCw className="w-6 h-6 text-[#38BDF8]/70 mx-auto" />
              <p className="text-sm font-semibold text-white">No Demo Requests Found</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {requests.length === 0
                  ? 'Click "Load Sample Demo Requests" above or submit a request from the player Withdrawals screen.'
                  : 'Adjust your search query or status filter.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#38BDF8]/10 max-h-[540px] overflow-y-auto">
              {filteredRequests.map((req) => {
                const isSelected = selectedRequest?.requestId === req.requestId;
                return (
                  <button
                    key={req.requestId}
                    type="button"
                    onClick={() => setSelectedId(req.requestId)}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-gradient-to-r from-[#2563EB]/25 via-[#0EA5E9]/12 to-[#991B1B]/12'
                        : 'hover:bg-[#38BDF8]/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-white truncate">
                        {req.requestId}
                      </span>
                      <span className="font-mono text-sm font-bold text-white tabular-nums shrink-0">
                        {formatRupees(req.displayAmount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-[#7DD3FC]/80 truncate">
                        User: {req.userId}
                      </span>
                      <WithdrawalStatusIndicator status={req.status} />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                      <span className="text-[#F87171] font-semibold">SIMULATED</span>
                      <span className="tabular-nums">{formatIsoTimestamp(req.createdAt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Details Panel */}
        <div className="lg:col-span-7 relative overflow-hidden bg-gradient-to-b from-[#0F192D] to-[#0B111E] border border-[#38BDF8]/20 rounded-xl p-5 space-y-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#38BDF8] via-[#2563EB] to-[#991B1B]"
          />
          {!selectedRequest ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Select a demo withdrawal request to inspect its details, admin notes, and status history.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#38BDF8]/15">
                <div className="space-y-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <h4 className="font-mono text-lg font-bold text-white">
                      {selectedRequest.requestId}
                    </h4>
                    <span className="text-[11px] font-mono font-semibold text-[#F87171]">
                      SIMULATED
                    </span>
                  </div>
                  <p className="font-mono text-xs text-[#7DD3FC]/80">
                    User ID: {selectedRequest.userId} · @{selectedRequest.username}
                  </p>
                </div>
                <div className="sm:text-right space-y-1">
                  <p className="font-mono text-2xl font-bold text-white tabular-nums">
                    {formatRupees(selectedRequest.displayAmount)}
                  </p>
                  <WithdrawalStatusIndicator status={selectedRequest.status} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#070C17] border border-[#38BDF8]/15 rounded-lg p-3.5">
                <div>
                  <p className="text-[#7DD3FC]/80">Demo Destination</p>
                  <p className="text-slate-100 font-medium mt-0.5">
                    {selectedRequest.destinationLabel}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {selectedRequest.destinationMasked}
                  </p>
                </div>
                <div>
                  <p className="text-[#7DD3FC]/80">Timestamps</p>
                  <p className="font-mono text-[11px] text-slate-300 tabular-nums mt-0.5">
                    Created: {formatIsoTimestamp(selectedRequest.createdAt)}
                  </p>
                  <p className="font-mono text-[11px] text-slate-300 tabular-nums">
                    Updated: {formatIsoTimestamp(selectedRequest.updatedAt)}
                  </p>
                </div>
              </div>

              {/* Admin Note & Demo Status Update Controls */}
              <div className="space-y-3">
                <label
                  htmlFor="admin-demo-withdrawal-note"
                  className="block text-xs font-semibold text-[#BAE6FD]"
                >
                  Admin Review Note (Saved with Status Change)
                </label>
                <textarea
                  id="admin-demo-withdrawal-note"
                  rows={2}
                  maxLength={300}
                  value={adminNoteDraft}
                  onChange={(e) => setAdminNoteDraft(e.target.value)}
                  placeholder="Write an internal review note for this simulated request..."
                  className="w-full bg-[#070C17] border border-[#38BDF8]/20 rounded-lg px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#38BDF8]"
                />
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-400">
                    Set Simulated Status (Does not send real money or change wallet balances):
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {DEMO_WITHDRAWAL_STATUSES.map((status) => {
                      const isCurrent = selectedRequest.status === status;
                      const isDanger = status === 'failed' || status === 'cancelled';
                      return (
                        <button
                          key={status}
                          type="button"
                          onClick={() => handleStatusUpdate(status)}
                          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                            isCurrent
                              ? isDanger
                                ? 'bg-gradient-to-r from-[#7F1D1D] to-[#991B1B] border-[#F87171]/45 text-white'
                                : 'bg-gradient-to-r from-[#2563EB] to-[#0284C7] border-[#38BDF8]/50 text-white'
                              : isDanger
                                ? 'bg-[#070C17] border-[#991B1B]/35 text-rose-200 hover:border-[#F87171]/60 hover:bg-[#991B1B]/20'
                                : 'bg-[#070C17] border-[#38BDF8]/18 text-slate-200 hover:border-[#38BDF8]/50 hover:text-white'
                          }`}
                        >
                          {DEMO_WITHDRAWAL_STATUS_LABELS[status]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Status History */}
              <div className="space-y-2.5 pt-3 border-t border-[#38BDF8]/12">
                <h5 className="text-xs font-semibold text-[#BAE6FD]">
                  Status History ({selectedRequest.statusHistory.length})
                </h5>
                <ol className="space-y-2">
                  {selectedRequest.statusHistory.map((evt) => (
                    <li
                      key={evt.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] bg-[#070C17] border border-[#38BDF8]/12 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-white">
                          {evt.fromStatus === 'created'
                            ? 'Created'
                            : DEMO_WITHDRAWAL_STATUS_LABELS[evt.fromStatus]}{' '}
                          → {DEMO_WITHDRAWAL_STATUS_LABELS[evt.toStatus]}
                        </span>
                        <span className="text-slate-400">
                          {' '}
                          · {evt.actorRole} · {evt.note}
                        </span>
                      </div>
                      <span className="font-mono text-slate-500 tabular-nums shrink-0">
                        {formatIsoTimestamp(evt.timestamp)}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Row: Configurable Demo Limits + Future Provider Readiness */}
      <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSaveConfig}
          className="lg:col-span-7 bg-[#0E1626] border border-[#38BDF8]/20 rounded-xl p-5 space-y-4"
        >
          <h4 className="font-display text-base font-bold text-white">
            Configurable Demo Withdrawal Limits
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[#7DD3FC]/80 mb-1">Min Amount (₹)</label>
              <input
                type="number"
                min={10}
                max={100000}
                value={minDraft}
                onChange={(e) => setMinDraft(Math.max(10, Math.trunc(Number(e.target.value) || 10)))}
                className="w-full min-h-[40px] bg-[#070C17] border border-[#38BDF8]/20 rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#7DD3FC]/80 mb-1">Max Amount (₹)</label>
              <input
                type="number"
                min={minDraft}
                max={500000}
                value={maxDraft}
                onChange={(e) =>
                  setMaxDraft(Math.max(minDraft, Math.trunc(Number(e.target.value) || minDraft)))
                }
                className="w-full min-h-[40px] bg-[#070C17] border border-[#38BDF8]/20 rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#7DD3FC]/80 mb-1">Daily Cap (₹)</label>
              <input
                type="number"
                min={maxDraft}
                max={1000000}
                value={dailyDraft}
                onChange={(e) =>
                  setDailyDraft(Math.max(maxDraft, Math.trunc(Number(e.target.value) || maxDraft)))
                }
                className="w-full min-h-[40px] bg-[#070C17] border border-[#38BDF8]/20 rounded-lg px-3 py-2 font-mono text-xs text-white focus:outline-none focus:border-[#38BDF8]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-[#7DD3FC]/80 mb-1">
              Player Availability Message
            </label>
            <input
              type="text"
              maxLength={260}
              value={messageDraft}
              onChange={(e) => setMessageDraft(e.target.value)}
              className="w-full min-h-[40px] bg-[#070C17] border border-[#38BDF8]/20 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#38BDF8]"
            />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={enabledDraft}
                onChange={(e) => setEnabledDraft(e.target.checked)}
                className="accent-[#38BDF8]"
              />
              Allow new demo withdrawal requests
            </label>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0284C7] hover:from-[#2563EB] hover:to-[#38BDF8] border border-[#38BDF8]/30 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Save Demo Limits
            </button>
          </div>
        </form>

        {/* Future Payout Provider Architecture Status */}
        <section className="lg:col-span-5 relative overflow-hidden bg-gradient-to-br from-[#0E1626] via-[#0C1322] to-[#1D0B11] border border-[#991B1B]/35 rounded-xl p-5 space-y-3">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#2563EB] via-[#38BDF8] to-[#991B1B]"
          />
          <h4 className="font-display text-base font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
            Payout Provider Readiness
          </h4>
          <p className="text-xs text-slate-300/80 leading-relaxed">
            {payoutCaps.statusNote}
          </p>
          <dl className="divide-y divide-[#38BDF8]/10 text-xs pt-1">
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Active Adapter</dt>
              <dd className="font-mono font-semibold text-[#F87171]">Unconfigured (Demo)</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Server-Side Initiation</dt>
              <dd className="font-mono text-[#7DD3FC]">Interface Ready</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Webhook Verification</dt>
              <dd className="font-mono text-[#7DD3FC]">Interface Ready</dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <dt className="text-slate-400">Idempotency &amp; Audit</dt>
              <dd className="font-mono text-[#7DD3FC]">Interface Ready</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
};
