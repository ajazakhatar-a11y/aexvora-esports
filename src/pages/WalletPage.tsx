import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Landmark,
  PlusCircle,
  QrCode,
  RefreshCw,
  Search,
  Trophy,
  X,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AddMoneyModal } from '../components/wallet/AddMoneyModal';
import {
  isCreditedTopupStatus,
  isPendingTopupStatus,
} from '../services/paymentGatewayService';
import {
  buildDefaultPhonePeConfig,
  getPhonePeConfig,
  isActiveWithdrawalStatus,
  isPaidWithdrawalStatus,
  listUserTopupRequests,
  listUserWithdrawalRequests,
  listWalletTransactions,
  maskUpiId,
  submitWithdrawalRequest,
  subscribePhonePeConfig,
  subscribeUserTopupRequests,
  subscribeUserWalletTransactions,
  subscribeUserWithdrawalRequests,
} from '../services/walletService';
import {
  PaymentSettings,
  WalletTopupRequest,
  WalletTransaction,
  WalletTransactionType,
  WalletWithdrawalRequest,
} from '../types';
import { formatDateTime, formatRupees, getErrorMessage } from '../utils/format';
import { filterWalletTransactions } from '../utils/walletAudit';
import { SkeletonRows, SmoothSegmentedBar, StatusLabel } from '../components/common/UIPrimitives';

type WalletTab = 'ledger' | 'withdrawals';
type ActiveSheet = 'none' | 'add' | 'withdraw';

const LEDGER_PAGE_SIZE = 15;

export const WalletPage: React.FC = () => {
  const { firebaseUser, profile, wallet, isVerified, isSuperAdmin, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [topupRequests, setTopupRequests] = useState<WalletTopupRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<WalletWithdrawalRequest[]>([]);
  const [phonePeConfig, setPhonePeConfig] = useState<PaymentSettings>(() =>
    buildDefaultPhonePeConfig()
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState<WalletTab>('ledger');
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>('none');

  // Ledger filters & pagination
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | WalletTransactionType>('all');
  const [ledgerPage, setLedgerPage] = useState(1);

  // Withdraw form
  const [withdrawAmount, setWithdrawAmount] = useState<number>(100);
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [withdrawName, setWithdrawName] = useState('');
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  const loadWalletData = async (silent = false) => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    if (!silent) {
      setLoading(true);
    }
    try {
      const [txList, reqList, wdrList, cfg] = await Promise.all([
        listWalletTransactions(firebaseUser.uid),
        listUserTopupRequests(firebaseUser.uid),
        listUserWithdrawalRequests(firebaseUser.uid),
        getPhonePeConfig(),
      ]);
      setTransactions(txList);
      setTopupRequests(reqList);
      setWithdrawals(wdrList);
      setPhonePeConfig(cfg);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load wallet activity.'), 'error');
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) {
      setTransactions([]);
      setTopupRequests([]);
      setWithdrawals([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let initialLoaded = 0;
    const markReady = () => {
      initialLoaded += 1;
      if (initialLoaded >= 2) {
        setLoading(false);
      }
    };

    const unsubCfg = subscribePhonePeConfig((cfg) => {
      setPhonePeConfig(cfg);
    });
    const unsubTx = subscribeUserWalletTransactions(
      uid,
      (items) => {
        setTransactions(items);
        markReady();
      },
      () => {
        markReady();
      }
    );
    const unsubTopups = subscribeUserTopupRequests(
      uid,
      (items) => {
        setTopupRequests(items);
        markReady();
      },
      () => {
        markReady();
      }
    );
    const unsubWithdrawals = subscribeUserWithdrawalRequests(uid, (items) => {
      setWithdrawals(items);
    });

    return () => {
      unsubCfg();
      unsubTx();
      unsubTopups();
      unsubWithdrawals();
    };
  }, [firebaseUser?.uid]);

  const breakdown = useMemo(() => {
    let deposit = 0;
    let winnings = 0;
    let bonus = 0;
    for (const tx of transactions) {
      if (tx.amount <= 0) continue;
      if (tx.type === 'deposit') deposit += tx.amount;
      else if (
        tx.type === 'reward' ||
        (tx.type === 'tournament_activity' &&
          !tx.description.toLowerCase().includes('refund'))
      ) {
        winnings += tx.amount;
      } else if (tx.type === 'admin_adjustment') {
        bonus += tx.amount;
      }
    }
    return { deposit, winnings, bonus };
  }, [transactions]);

  const filteredTransactions = useMemo(
    () =>
      filterWalletTransactions(transactions, {
        search: ledgerSearch,
        type: ledgerTypeFilter,
      }),
    [transactions, ledgerSearch, ledgerTypeFilter]
  );

  const totalLedgerPages = Math.max(1, Math.ceil(filteredTransactions.length / LEDGER_PAGE_SIZE));
  const safeLedgerPage = Math.min(ledgerPage, totalLedgerPages);
  const paginatedTransactions = useMemo(() => {
    const start = (safeLedgerPage - 1) * LEDGER_PAGE_SIZE;
    return filteredTransactions.slice(start, start + LEDGER_PAGE_SIZE);
  }, [filteredTransactions, safeLedgerPage]);

  useEffect(() => {
    setLedgerPage(1);
  }, [ledgerSearch, ledgerTypeFilter]);

  if (!firebaseUser) return null;

  const availableBalance = wallet?.availablePoints ?? 0;
  const reservedBalance = wallet?.reservedPoints ?? 0;
  const legacyPendingTotal = withdrawals
    .filter((w) => !w.fundsReserved && w.status === 'pending')
    .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  const pendingWithdrawTotal = reservedBalance + legacyPendingTotal;
  const withdrawableBalance = Math.max(0, availableBalance - legacyPendingTotal);
  const unapprovedTopups = topupRequests.filter((r) => !isCreditedTopupStatus(r.status));
  const ledgerTotalCount = transactions.length + unapprovedTopups.length;

  const openWithdrawSheet = () => {
    setWithdrawAmount(
      withdrawableBalance >= 10 ? Math.min(100, withdrawableBalance) : 10
    );
    setActiveSheet('withdraw');
  };

  const handleSubmitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVerified) {
      showToast('Verify your email address first.', 'error');
      return;
    }
    if (withdrawAmount < 10 || withdrawAmount > 50000) {
      showToast('Withdrawal amount must be between ₹10 and ₹50,000.', 'error');
      return;
    }
    if (withdrawAmount > withdrawableBalance) {
      showToast(
        pendingWithdrawTotal > 0
          ? `Maximum withdrawable right now is ${formatRupees(withdrawableBalance)} (${formatRupees(pendingWithdrawTotal)} pending).`
          : 'Insufficient wallet balance for this withdrawal.',
        'error'
      );
      return;
    }
    const cleanUpi = withdrawUpi.trim();
    if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(cleanUpi)) {
      showToast('Enter a valid UPI ID without spaces (e.g. yourname@ybl).', 'error');
      return;
    }
    setSubmittingWithdraw(true);
    try {
      await submitWithdrawalRequest({
        userId: firebaseUser.uid,
        username: profile?.username || 'player',
        amount: withdrawAmount,
        upiId: cleanUpi,
        accountName: withdrawName,
        availableBalance,
      });
      setWithdrawUpi('');
      setWithdrawName('');
      setActiveSheet('none');
      setActiveTab('withdrawals');
      showToast(
        'Withdrawal submitted! Amount has been reserved while payout is verified.',
        'success'
      );
      void loadWalletData(true);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to request withdrawal.'), 'error');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-4">
      {/* Main Wallet Balance Card */}
      <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-5">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[3px] cz-glow-line" />
        <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-16 w-48 h-48 rounded-full cz-ambient-glow-sky blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 w-52 h-52 rounded-full cz-ambient-glow-red blur-2xl" />

        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#7DD3FC]">
              Total Wallet Balance
            </p>
            <p className="font-mono text-3xl sm:text-4xl font-bold text-white tracking-tight tabular-nums mt-1">
              {formatRupees(availableBalance)}
            </p>
            {pendingWithdrawTotal > 0 && (
              <p className="text-xs font-mono text-[#F87171] mt-1">
                {formatRupees(pendingWithdrawTotal)} reserved ·{' '}
                {formatRupees(withdrawableBalance)} withdrawable
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await Promise.all([refreshSession(), loadWalletData(true)]);
              } catch (err) {
                showToast(getErrorMessage(err, 'Failed to sync wallet.'), 'error');
              } finally {
                setRefreshing(false);
              }
            }}
            aria-label="Sync wallet"
            className="p-2.5 rounded-xl border border-[#38BDF8]/25 bg-[#081226] text-[#7DD3FC] hover:bg-[#102447] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#38BDF8]' : ''}`} />
          </button>
        </div>

        {/* Deposit | Winnings | Bonus Breakdown */}
        <div className="relative grid grid-cols-3 gap-2.5">
          <div className="rounded-xl cz-glow-inset px-3 py-2.5">
            <p className="text-[11px] text-slate-400">Deposit</p>
            <p className="font-mono text-sm sm:text-base font-bold text-white tabular-nums mt-0.5">
              {formatRupees(breakdown.deposit)}
            </p>
          </div>
          <div className="rounded-xl cz-glow-inset px-3 py-2.5">
            <p className="text-[11px] text-slate-400">Winnings</p>
            <p className="font-mono text-sm sm:text-base font-bold text-[#7DD3FC] tabular-nums mt-0.5">
              {formatRupees(breakdown.winnings)}
            </p>
          </div>
          <div className="rounded-xl cz-glow-inset px-3 py-2.5">
            <p className="text-[11px] text-slate-400">Bonus</p>
            <p className="font-mono text-sm sm:text-base font-bold text-[#F87171] tabular-nums mt-0.5">
              {formatRupees(breakdown.bonus)}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="relative grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setActiveSheet('add')}
            className="flex items-center justify-center gap-2 py-3 px-4 min-h-[44px] rounded-xl cz-glow-btn font-semibold text-sm cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Add Money
          </button>
          <button
            type="button"
            onClick={openWithdrawSheet}
            className="flex items-center justify-center gap-2 py-3 px-4 min-h-[44px] rounded-xl cz-glow-btn-red font-semibold text-sm cursor-pointer"
          >
            <Landmark className="w-4 h-4" />
            Withdraw
          </button>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#38BDF8]/15">
          <Link
            to="/withdrawals"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7DD3FC] hover:text-white transition-colors"
          >
            <Landmark className="w-3.5 h-3.5 text-[#38BDF8]" />
            Open Withdrawal Screen (Demo) →
          </Link>
          {isSuperAdmin && (
            <Link
              to="/super-admin"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F87171] hover:text-white transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              Manage Payment Settings →
            </Link>
          )}
        </div>
      </section>

      {/* Smooth Gliding Two-Tab Bar: Ledger | Withdrawals */}
      <SmoothSegmentedBar
        ariaLabel="Wallet sections"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { id: 'ledger', label: 'Ledger', count: ledgerTotalCount },
          { id: 'withdrawals', label: 'Withdrawals', count: withdrawals.length },
        ]}
      />

      {/* Tab Content */}
      {loading ? (
        <SkeletonRows rows={3} />
      ) : activeTab === 'ledger' ? (
        ledgerTotalCount === 0 ? (
          <div className="relative overflow-hidden cz-glow-card rounded-2xl py-12 px-4 text-center space-y-3">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#0C2042] border border-[#38BDF8]/30 text-[#38BDF8] flex items-center justify-center">
              <Trophy className="w-6 h-6" />
            </div>
            <h3 className="font-display text-lg font-bold text-white">
              No Transactions Yet
            </h3>
            <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
              Add funds via UPI or join a tournament to see your wallet ledger.
            </p>
            <button
              type="button"
              onClick={() => setActiveSheet('add')}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[42px] rounded-xl cz-glow-btn text-xs font-semibold cursor-pointer"
            >
              Add Money
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {unapprovedTopups.map((req) => {
              const isPending = isPendingTopupStatus(req.status);
              return (
                <div
                  key={req.id}
                  className={`rounded-2xl p-3.5 flex items-center justify-between gap-3 ${
                    isPending ? 'cz-glow-card' : 'cz-glow-card-red'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                        isPending
                          ? 'bg-[#0C1F3E] border-[#38BDF8]/30 text-[#38BDF8]'
                          : 'bg-[#2A0B12] border-[#DC2626]/40 text-[#F87171]'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        Deposit Request {req.paymentMethod ? `· ${req.paymentMethod.toUpperCase()}` : ''}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {isPending
                          ? 'Awaiting verification'
                          : req.rejectionReason || `Deposit ${req.status}`}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                        {formatDateTime(req.createdAt)}
                        {req.utrNumber ? ` · Order: ${req.utrNumber}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono text-sm font-bold tabular-nums ${
                        isPending ? 'text-[#7DD3FC]' : 'text-[#F87171]'
                      }`}
                    >
                      {formatRupees(req.amount)}
                    </p>
                    <div className="mt-0.5">
                      <StatusLabel status={req.status} />
                    </div>
                  </div>
                </div>
              );
            })}

            {transactions.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#38BDF8]/75 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search deposit, tournament, or reason..."
                    className="w-full min-h-[40px] cz-glow-input rounded-xl pl-8 pr-3 py-2 text-xs"
                  />
                </div>
                <select
                  value={ledgerTypeFilter}
                  onChange={(e) =>
                    setLedgerTypeFilter(e.target.value as 'all' | WalletTransactionType)
                  }
                  className="min-h-[40px] cz-glow-input rounded-xl px-3 py-2 text-xs"
                >
                  <option value="all">All Types ({transactions.length})</option>
                  <option value="deposit">Deposits</option>
                  <option value="reward">Winnings / Rewards</option>
                  <option value="tournament_entry">Match Entries</option>
                  <option value="refund">Refunds</option>
                  <option value="reversal">Reversals</option>
                  <option value="withdrawal">Withdrawals</option>
                  <option value="admin_adjustment">Adjustments</option>
                </select>
              </div>
            )}

            {filteredTransactions.length === 0 && transactions.length > 0 ? (
              <div className="cz-glow-card rounded-2xl p-6 text-center text-xs text-slate-400">
                No ledger entries match your search/filter.
              </div>
            ) : (
              paginatedTransactions.map((tx) => {
                const isCredit = tx.amount >= 0;
                const title =
                  tx.type === 'deposit'
                    ? 'Deposit'
                    : tx.type === 'withdrawal'
                      ? 'Withdrawal'
                      : tx.type === 'tournament_entry'
                        ? 'Match Entry'
                        : tx.type === 'reward'
                          ? 'Winnings'
                          : tx.type === 'refund'
                            ? 'Refund'
                            : tx.type === 'reversal'
                              ? 'Reversal'
                              : tx.type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                return (
                  <div
                    key={tx.id}
                    className="cz-glow-card cz-glow-card-hover rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                          isCredit
                            ? 'bg-[#0C2042] border-[#38BDF8]/30 text-[#38BDF8]'
                            : 'bg-[#2A0B12] border-[#DC2626]/35 text-[#F87171]'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white">
                          {title}
                        </p>
                        <p className="text-xs text-slate-400 truncate">{tx.description}</p>
                        <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                          {formatDateTime(tx.createdAt)}
                          {tx.paymentReference || tx.referenceId
                            ? ` · Ref: ${tx.paymentReference || tx.referenceId}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-sm font-bold tabular-nums ${
                          isCredit ? 'text-[#7DD3FC]' : 'text-[#F87171]'
                        }`}
                      >
                        {isCredit ? `+${formatRupees(tx.amount)}` : formatRupees(tx.amount)}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 mt-0.5 tabular-nums">
                        Bal: {formatRupees(tx.balanceAfter)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}

            {totalLedgerPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
                <span className="font-mono tabular-nums">
                  Page {safeLedgerPage} / {totalLedgerPages} ({filteredTransactions.length} entries)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeLedgerPage <= 1}
                    onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1730] border border-[#38BDF8]/25 text-slate-200 hover:text-white hover:border-[#38BDF8]/50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safeLedgerPage >= totalLedgerPages}
                    onClick={() => setLedgerPage((p) => Math.min(totalLedgerPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B1730] border border-[#38BDF8]/25 text-slate-200 hover:text-white hover:border-[#38BDF8]/50 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )
      ) : withdrawals.length === 0 ? (
        <div className="relative overflow-hidden cz-glow-card rounded-2xl py-12 px-4 text-center space-y-3">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line-red" />
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#2A0B12] border border-[#DC2626]/35 text-[#F87171] flex items-center justify-center">
            <Landmark className="w-6 h-6" />
          </div>
          <h3 className="font-display text-lg font-bold text-white">
            No Withdrawals Yet
          </h3>
          <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
            Withdraw your available Rupee balance directly to your UPI ID.
          </p>
          <button
            type="button"
            onClick={openWithdrawSheet}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[42px] rounded-xl cz-glow-btn-red text-xs font-semibold cursor-pointer"
          >
            Withdraw ₹
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="cz-glow-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-300">
            Withdrawal amounts are reserved immediately. Failed, rejected, or reversed payouts are credited back automatically.
          </div>
          {withdrawals.map((req) => {
            const paid = isPaidWithdrawalStatus(req.status);
            const active = isActiveWithdrawalStatus(req.status);
            const maskedUpi = req.maskedUpiId || maskUpiId(req.upiId);
            return (
              <div
                key={req.id}
                className="cz-glow-card rounded-2xl p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                        paid
                          ? 'bg-[#0C2042] border-[#38BDF8]/35 text-[#7DD3FC]'
                          : active
                            ? 'bg-[#0E1E3C] border-[#2563EB]/40 text-[#60A5FA]'
                            : 'bg-[#2A0B12] border-[#DC2626]/40 text-[#F87171]'
                      }`}
                    >
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">
                        UPI Withdrawal
                      </p>
                      <p className="text-xs font-mono text-slate-400 truncate">{maskedUpi}</p>
                      <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                        {formatDateTime(req.createdAt)}
                        {req.payoutUtr ? ` · Ref: ${req.payoutUtr}` : ''}
                      </p>
                      {req.rejectionReason && (
                        <p className="text-[11px] text-[#F87171] mt-0.5">{req.rejectionReason}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-bold text-white tabular-nums">
                      {formatRupees(req.amount)}
                    </p>
                    <div className="mt-1">
                      <StatusLabel status={paid ? 'paid' : req.status} />
                    </div>
                  </div>
                </div>

                {(req.providerReference ||
                  req.ledgerTransactionId ||
                  (Array.isArray(req.statusHistory) && req.statusHistory.length > 0)) && (
                  <details className="text-[11px] text-slate-400 border-t border-[#38BDF8]/12 pt-2">
                    <summary className="cursor-pointer hover:text-[#7DD3FC]">
                      Payout Reference &amp; Timeline
                    </summary>
                    <div className="mt-1.5 space-y-1 font-mono text-slate-300">
                      {req.ledgerTransactionId && <p>Ledger Ref: {req.ledgerTransactionId}</p>}
                      {req.providerReference && <p>Provider Ref: {req.providerReference}</p>}
                      {Array.isArray(req.statusHistory) &&
                        req.statusHistory.map((h, idx) => (
                          <p key={idx}>
                            {h.previousStatus} → {h.newStatus} · {h.reason}
                          </p>
                        ))}
                    </div>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* DIRECT UPI PAYMENT & RECHARGE MODAL */}
      <AddMoneyModal
        open={activeSheet === 'add'}
        onClose={() => setActiveSheet('none')}
        userId={firebaseUser.uid}
        username={profile?.username || 'player'}
        userEmail={firebaseUser.email || undefined}
        availableBalance={availableBalance}
        isVerified={isVerified}
        config={phonePeConfig}
        topupRequests={topupRequests}
        onRefreshWallet={async () => {
          await Promise.all([refreshSession(), loadWalletData(true)]);
        }}
        onTopupSubmitted={() => {
          setActiveTab('ledger');
        }}
        showToast={showToast}
      />

      {/* BOTTOM SHEET / MODAL: WITHDRAW TO UPI */}
      {activeSheet === 'withdraw' && (
        <div
          className="fixed inset-0 z-50 bg-[#03060E]/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="relative overflow-hidden w-full max-w-md cz-glow-card rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[3px] cz-glow-line-red" />
            <div className="w-10 h-1 rounded-full bg-[#38BDF8]/30 mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Withdraw to UPI
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Withdrawable:{' '}
                  <strong className="font-mono text-[#7DD3FC] tabular-nums">
                    {formatRupees(withdrawableBalance)}
                  </strong>{' '}
                  · Min ₹10
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="p-2 rounded-lg bg-[#0B1730] border border-[#38BDF8]/20 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isVerified && (
              <div className="rounded-xl cz-glow-card-red p-3 text-xs text-rose-100">
                Please verify your email address before requesting a withdrawal.
              </div>
            )}

            {withdrawableBalance < 10 && (
              <div className="rounded-xl cz-glow-inset p-3 text-xs text-slate-300">
                {pendingWithdrawTotal > 0
                  ? `You have ${formatRupees(pendingWithdrawTotal)} reserved in active withdrawals. At least ₹10 withdrawable balance is required.`
                  : `Minimum ₹10 wallet balance is required to withdraw (current balance: ${formatRupees(availableBalance)}).`}
              </div>
            )}

            <form onSubmit={handleSubmitWithdraw} className="space-y-3.5">
              {withdrawableBalance >= 10 && (
                <div className="grid grid-cols-4 gap-2">
                  {[10, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      disabled={amt > withdrawableBalance}
                      onClick={() => setWithdrawAmount(amt)}
                      className={`py-2 min-h-[40px] rounded-lg font-mono text-xs font-semibold border transition-all disabled:opacity-35 cursor-pointer ${
                        withdrawAmount === amt
                          ? 'cz-glow-btn-red'
                          : 'bg-[#081226] border-[#38BDF8]/20 text-slate-200 hover:border-[#38BDF8]/45'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(Math.min(50000, withdrawableBalance))}
                    className={`py-2 min-h-[40px] rounded-lg font-mono text-xs font-semibold border transition-all cursor-pointer ${
                      withdrawAmount === Math.min(50000, withdrawableBalance)
                        ? 'cz-glow-btn-red'
                        : 'bg-[#081226] border-[#38BDF8]/25 text-[#7DD3FC] hover:border-[#38BDF8]/55'
                    }`}
                  >
                    MAX
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  required
                  min={10}
                  max={Math.min(50000, Math.max(10, withdrawableBalance))}
                  value={withdrawAmount || ''}
                  onChange={(e) => {
                    if (e.target.value === '') {
                      setWithdrawAmount(0);
                      return;
                    }
                    const parsed = Number(e.target.value);
                    setWithdrawAmount(
                      Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0
                    );
                  }}
                  className="w-full min-h-[44px] cz-glow-input rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Your PhonePe / UPI ID
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={100}
                  value={withdrawUpi}
                  onChange={(e) => setWithdrawUpi(e.target.value)}
                  placeholder="yournumber@ybl"
                  className="w-full min-h-[44px] cz-glow-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Account Holder Name (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={withdrawName}
                  onChange={(e) => setWithdrawName(e.target.value)}
                  placeholder="Name on PhonePe / bank"
                  className="w-full min-h-[44px] cz-glow-input rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <p className="text-[11px] text-slate-400">
                Payouts are verified and settled to your UPI ID. Requested amount is reserved immediately.
              </p>

              <button
                type="submit"
                disabled={submittingWithdraw || withdrawableBalance < 10 || !isVerified}
                className="w-full py-3 px-4 min-h-[46px] rounded-xl cz-glow-btn-red font-semibold text-sm disabled:opacity-50 cursor-pointer"
              >
                {withdrawableBalance < 10
                  ? 'Minimum ₹10 Required'
                  : submittingWithdraw
                    ? 'Submitting...'
                    : `Request ${formatRupees(withdrawAmount || 0)} Withdraw`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
