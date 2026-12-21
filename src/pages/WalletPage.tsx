import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Landmark,
  PlusCircle,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trophy,
  Upload,
  X,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  buildUpiIntentLinks,
  isCreditedTopupStatus,
  isPendingTopupStatus,
  validatePaymentReference,
} from '../services/paymentGatewayService';
import {
  buildDefaultPhonePeConfig,
  getPhonePeConfig,
  isActiveWithdrawalStatus,
  isPaidWithdrawalStatus,
  isSafeImageUrl,
  listUserTopupRequests,
  listUserWithdrawalRequests,
  listWalletTransactions,
  maskUpiId,
  submitWalletTopupRequest,
  submitWithdrawalRequest,
  subscribePhonePeConfig,
  subscribeUserTopupRequests,
  subscribeUserWalletTransactions,
  subscribeUserWithdrawalRequests,
} from '../services/walletService';
import {
  PaymentMethod,
  PaymentSettings,
  WalletTopupRequest,
  WalletTransaction,
  WalletTransactionType,
  WalletWithdrawalRequest,
} from '../types';
import { formatDateTime, formatRupees, getErrorMessage } from '../utils/format';
import { filterWalletTransactions } from '../utils/walletAudit';
import { SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

type WalletTab = 'ledger' | 'withdrawals';
type ActiveSheet = 'none' | 'add' | 'withdraw';

const PRESET_AMOUNTS = [20, 50, 100, 200, 500];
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

  // Add Money form
  const [addAmount, setAddAmount] = useState<number>(100);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('phonepe');
  const [utrNumber, setUtrNumber] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [submittingTopup, setSubmittingTopup] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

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
  const scannerAvailable = Boolean(
    phonePeConfig && phonePeConfig.enabled && isSafeImageUrl(phonePeConfig.qrImageUrl)
  );
  const unapprovedTopups = topupRequests.filter((r) => !isCreditedTopupStatus(r.status));
  const ledgerTotalCount = transactions.length + unapprovedTopups.length;
  const upiLinks = buildUpiIntentLinks({
    upiId: phonePeConfig?.upiId || '',
    merchantName: phonePeConfig?.merchantName || 'CLUTCHZONE',
    amount: addAmount >= 1 ? addAmount : 100,
    note: `CLUTCHZONE @${profile?.username || 'player'}`,
    transactionRef: `CZ${Date.now().toString().slice(-8)}`,
  });
  const refCheck = utrNumber.trim() ? validatePaymentReference(utrNumber) : null;

  const openWithdrawSheet = () => {
    setWithdrawAmount(
      withdrawableBalance >= 10 ? Math.min(100, withdrawableBalance) : 10
    );
    setActiveSheet('withdraw');
  };

  const handleCopyUpi = async () => {
    if (!phonePeConfig?.upiId) return;
    try {
      await navigator.clipboard.writeText(phonePeConfig.upiId);
      setCopiedUpi(true);
      showToast('UPI ID copied.', 'success');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      showToast('Could not copy UPI ID.', 'error');
    }
  };

  const handleSubmitTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVerified) {
      showToast('Verify your email address first.', 'error');
      return;
    }
    if (addAmount < 1 || addAmount > 50000) {
      showToast('Amount must be between ₹1 and ₹50,000.', 'error');
      return;
    }
    setSubmittingTopup(true);
    try {
      await submitWalletTopupRequest({
        userId: firebaseUser.uid,
        username: profile?.username || 'player',
        amount: addAmount,
        utrNumber,
        paymentMethod,
        screenshotFile: proofFile,
      });
      setUtrNumber('');
      setProofFile(null);
      setActiveSheet('none');
      setActiveTab('ledger');
      showToast('Payment submitted! Wallet credits once verified.', 'success');
      void loadWalletData(true);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to submit payment.'), 'error');
    } finally {
      setSubmittingTopup(false);
    }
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
      {/* Main Hero Wallet Card */}
      <section className="cz-hero-navy relative overflow-hidden rounded-2xl p-5 sm:p-6 space-y-5 text-white">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <div className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-[#38BDF8]/16 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 w-52 h-52 rounded-full bg-[#7C3AED]/18 blur-3xl" />

        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono font-bold tracking-wider uppercase text-[#7DD3FC]">
              Total Wallet Balance
            </p>
            <p className="font-mono text-4xl font-extrabold text-white tracking-tight tabular-nums mt-1 drop-shadow-sm">
              {formatRupees(availableBalance)}
            </p>
            {pendingWithdrawTotal > 0 && (
              <p className="text-[11px] font-mono text-amber-200 mt-1">
                {formatRupees(pendingWithdrawTotal)} reserved in active withdrawals ·{' '}
                {formatRupees(withdrawableBalance)} withdrawable
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/12 border border-white/22 backdrop-blur-sm text-[10px] font-bold tracking-wider uppercase text-sky-100">
              <ShieldCheck className="w-3.5 h-3.5 text-[#7DD3FC]" />
              Atomic Ledger
            </span>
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
              className="p-2 rounded-full bg-white/12 border border-white/22 text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#7DD3FC]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Deposit | Winnings | Bonus Breakdown */}
        <div className="relative grid grid-cols-3 gap-2.5 pt-1">
          <div className="rounded-xl bg-white/10 border border-white/18 backdrop-blur-sm px-3 py-2.5">
            <p className="text-[10px] font-bold tracking-wider uppercase text-sky-100/75">
              Deposit
            </p>
            <p className="font-mono text-sm sm:text-base font-extrabold text-white tabular-nums mt-0.5">
              {formatRupees(breakdown.deposit)}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/18 backdrop-blur-sm px-3 py-2.5">
            <p className="text-[10px] font-bold tracking-wider uppercase text-[#7DD3FC]">
              Winnings
            </p>
            <p className="font-mono text-sm sm:text-base font-extrabold text-[#7DD3FC] tabular-nums mt-0.5">
              {formatRupees(breakdown.winnings)}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-white/18 backdrop-blur-sm px-3 py-2.5">
            <p className="text-[10px] font-bold tracking-wider uppercase text-[#C4B5FD]">
              Bonus
            </p>
            <p className="font-mono text-sm sm:text-base font-extrabold text-[#C4B5FD] tabular-nums mt-0.5">
              {formatRupees(breakdown.bonus)}
            </p>
          </div>
        </div>

        {/* Dual Action Buttons: Add Money (Primary Brand Gradient) + Withdraw (Sleek Glass) */}
        <div className="relative grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={() => setActiveSheet('add')}
            className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-full cz-grad-brand text-white font-extrabold text-xs sm:text-sm tracking-wide uppercase hover:opacity-95 shadow-[0_10px_24px_-8px_rgba(79,70,229,0.65)] transition-all cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            Add Money
          </button>
          <button
            type="button"
            onClick={openWithdrawSheet}
            className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-full bg-white/14 border border-white/30 text-white font-extrabold text-xs sm:text-sm tracking-wide uppercase hover:bg-white/22 backdrop-blur-sm transition-all cursor-pointer"
          >
            <Landmark className="w-4 h-4" />
            Withdraw
          </button>
        </div>

        {isSuperAdmin && (
          <div className="relative pt-1 flex justify-end">
            <Link
              to="/super-admin"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#7DD3FC] hover:text-white transition-colors"
            >
              <QrCode className="w-3.5 h-3.5" />
              Manage Owner PhonePe Scanner →
            </Link>
          </div>
        )}
      </section>

      {/* Two-Tab Bar: Ledger | Withdrawals */}
      <div className="cz-glass rounded-xl p-1.5 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`py-2.5 rounded-lg text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            activeTab === 'ledger'
              ? 'cz-grad-brand text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F1D35]'
          }`}
        >
          Ledger ({ledgerTotalCount})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('withdrawals')}
          className={`py-2.5 rounded-lg text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            activeTab === 'withdrawals'
              ? 'cz-grad-brand text-white shadow-sm'
              : 'text-[#475569] hover:text-[#0F1D35]'
          }`}
        >
          Withdrawals ({withdrawals.length})
        </button>
      </div>

      {/* Tab Content */}
      {loading ? (
        <SkeletonRows rows={3} />
      ) : activeTab === 'ledger' ? (
        ledgerTotalCount === 0 ? (
          <div className="cz-glass rounded-2xl py-12 px-4 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl cz-grad-brand text-white flex items-center justify-center shadow-md">
              <Trophy className="w-7 h-7" />
            </div>
            <h3 className="font-display text-lg font-bold text-[#0F1D35]">
              No Transactions Yet
            </h3>
            <p className="text-xs text-[#475569] max-w-xs mx-auto leading-relaxed">
              Add funds via PhonePe UPI or join a tournament to see your wallet ledger.
            </p>
            <button
              type="button"
              onClick={() => setActiveSheet('add')}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full cz-grad-brand text-white text-xs font-extrabold shadow-sm hover:opacity-95 cursor-pointer"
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
                  className={`cz-glass rounded-xl p-3.5 flex items-center justify-between gap-3 border-l-4 ${
                    isPending ? 'border-l-amber-500' : 'border-l-rose-500'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isPending ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'
                    }`}>
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#102A43]">
                        Deposit Request {req.paymentMethod ? `· ${req.paymentMethod.toUpperCase()}` : ''}
                      </p>
                      <p className="text-xs text-[#5A7184] truncate">
                        {isPending
                          ? 'Awaiting bank statement verification'
                          : req.rejectionReason || `Deposit ${req.status}`}
                      </p>
                      <p className="text-[11px] font-mono text-[#5A7184] truncate mt-0.5">
                        {formatDateTime(req.createdAt)} · Ref: {req.utrNumber}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono text-sm font-extrabold tabular-nums ${
                        isPending ? 'text-amber-800' : 'text-rose-600'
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
                  <Search className="w-3.5 h-3.5 text-[#5A7184] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search UTR, tournament, or reason..."
                    className="w-full bg-white border border-[#CFE2F7] rounded-lg pl-8 pr-3 py-2 text-xs text-[#102A43]"
                  />
                </div>
                <select
                  value={ledgerTypeFilter}
                  onChange={(e) =>
                    setLedgerTypeFilter(e.target.value as 'all' | WalletTransactionType)
                  }
                  className="bg-white border border-[#CFE2F7] rounded-lg px-3 py-2 text-xs text-[#102A43]"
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
              <div className="cz-glass rounded-xl p-6 text-center text-xs text-[#4A607A]">
                No ledger entries match your search/filter.
              </div>
            ) : (
              paginatedTransactions.map((tx) => {
                const isCredit = tx.amount >= 0;
                const title =
                  tx.type === 'deposit'
                    ? 'DEPOSIT'
                    : tx.type === 'withdrawal'
                      ? 'WITHDRAWAL'
                      : tx.type === 'tournament_entry'
                        ? 'MATCH ENTRY'
                        : tx.type === 'reward'
                          ? 'WINNINGS'
                          : tx.type === 'refund'
                            ? 'REFUND'
                            : tx.type === 'reversal'
                              ? 'REVERSAL'
                              : tx.type.replace(/_/g, ' ').toUpperCase();
                return (
                  <div
                    key={tx.id}
                    className={`cz-glass rounded-xl p-3.5 flex items-center justify-between gap-3 border-l-4 ${
                      isCredit ? 'border-l-emerald-500' : 'border-l-rose-500'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isCredit
                          ? 'bg-emerald-50 text-emerald-600'
                          : 'bg-rose-50 text-rose-600'
                      }`}>
                        {isCredit ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#0F1D35]">
                          {title}
                        </p>
                        <p className="text-xs text-[#475569] truncate">{tx.description}</p>
                        <p className="text-[11px] font-mono text-[#64748B] truncate mt-0.5">
                          {formatDateTime(tx.createdAt)}
                          {tx.paymentReference || tx.referenceId
                            ? ` · Ref: ${tx.paymentReference || tx.referenceId}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-sm font-extrabold tabular-nums ${
                          isCredit ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isCredit ? `+${formatRupees(tx.amount)}` : formatRupees(tx.amount)}
                      </p>
                      <p className="text-[10px] font-mono text-[#5A7184] mt-0.5">
                        Bal: {formatRupees(tx.balanceAfter)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}

            {totalLedgerPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-[#5A7184]">
                <span className="font-mono">
                  Page {safeLedgerPage} / {totalLedgerPages} ({filteredTransactions.length} entries)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeLedgerPage <= 1}
                    onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#CFE2F7] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safeLedgerPage >= totalLedgerPages}
                    onClick={() => setLedgerPage((p) => Math.min(totalLedgerPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#CFE2F7] disabled:opacity-40 cursor-pointer"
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
        <div className="cz-glass rounded-2xl py-12 px-4 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl cz-grad-brand text-white flex items-center justify-center shadow-md">
            <Landmark className="w-7 h-7" />
          </div>
          <h3 className="font-display text-lg font-bold text-[#0F1D35]">
            No Withdrawals Yet
          </h3>
          <p className="text-xs text-[#475569] max-w-xs mx-auto leading-relaxed">
            Withdraw your available Rupee balance directly to your PhonePe or UPI ID.
          </p>
          <button
            type="button"
            onClick={openWithdrawSheet}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full cz-grad-brand text-xs font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer"
          >
            Withdraw ₹
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="cz-glass rounded-xl px-3.5 py-2.5 text-[11px] text-[#475569] border-l-4 border-l-[#4F46E5]">
            Withdrawal amounts are reserved immediately. Failed, rejected, or reversed payouts are credited back to your wallet automatically.
          </div>
          {withdrawals.map((req) => {
            const paid = isPaidWithdrawalStatus(req.status);
            const active = isActiveWithdrawalStatus(req.status);
            const maskedUpi = req.maskedUpiId || maskUpiId(req.upiId);
            return (
              <div
                key={req.id}
                className={`cz-glass rounded-xl p-3.5 space-y-2 border-l-4 ${
                  paid ? 'border-l-emerald-500' : active ? 'border-l-[#4F46E5]' : 'border-l-rose-500'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      paid
                        ? 'bg-emerald-50 text-emerald-700'
                        : active
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'bg-rose-50 text-rose-700'
                    }`}>
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-[#102A43]">
                        UPI WITHDRAWAL
                      </p>
                      <p className="text-xs font-mono text-[#5A7184] truncate">{maskedUpi}</p>
                      <p className="text-[11px] font-mono text-[#5A7184] truncate mt-0.5">
                        {formatDateTime(req.createdAt)}
                        {req.payoutUtr ? ` · UTR: ${req.payoutUtr}` : ''}
                      </p>
                      {req.rejectionReason && (
                        <p className="text-[11px] text-rose-600 mt-0.5">{req.rejectionReason}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-extrabold text-[#102A43] tabular-nums">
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
                  <details className="text-[11px] text-[#5A7184] border-t border-[#EBF2FA] pt-2">
                    <summary className="cursor-pointer hover:text-[#102A43]">
                      Payout Reference &amp; Timeline
                    </summary>
                    <div className="mt-1.5 space-y-1 font-mono">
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

      {/* BOTTOM SHEET / MODAL: ADD MONEY TO WALLET (PHONEPE QR) */}
      {activeSheet === 'add' && (
        <div
          className="fixed inset-0 z-50 bg-[#102A43]/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="relative overflow-hidden w-full max-w-md bg-white/95 backdrop-blur-xl border-t sm:border border-[#4F46E5]/25 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="hidden sm:block absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
            <div className="w-10 h-1 rounded-full cz-rainbow-bar mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-extrabold tracking-wide uppercase cz-text-gradient-brand">
                  Add Money to Wallet
                </h3>
                <p className="text-xs text-[#4A607A] mt-0.5">
                  Limits: ₹1 – ₹50,000 per transaction.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="p-1.5 rounded-lg bg-[#F4F9FF] text-[#5A7184] hover:text-[#102A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!scannerAvailable ? (
              <div className="bg-[#F4F9FF] border border-[#DCE9F8] rounded-xl p-6 text-center space-y-2">
                <QrCode className="w-8 h-8 text-[#5A7184] mx-auto" />
                <p className="text-sm font-bold text-[#102A43]">
                  PhonePe Scanner Unavailable
                </p>
                <p className="text-xs text-[#5A7184]">
                  The owner has not enabled the PhonePe QR scanner yet.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitTopup} className="space-y-4">
                {/* Preset Chips */}
                <div className="grid grid-cols-5 gap-2">
                  {PRESET_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAddAmount(amt)}
                      className={`py-2 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer ${
                        addAmount === amt
                          ? 'bg-amber-100 border-amber-400 text-amber-800'
                          : 'bg-[#F4F9FF] border-[#CFE2F7] text-[#102A43] hover:border-[#93C5FD]'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                </div>

                {/* Custom Amount */}
                <div>
                  <label className="block text-[11px] text-[#5A7184] mb-1">
                    Custom Amount (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={50000}
                    value={addAmount || ''}
                    onChange={(e) => {
                      if (e.target.value === '') {
                        setAddAmount(0);
                        return;
                      }
                      const parsed = Number(e.target.value);
                      setAddAmount(Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0);
                    }}
                    className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-[#102A43]"
                  />
                </div>

                {/* Owner PhonePe QR Scanner */}
                <div className="bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl p-4 flex flex-col items-center text-center space-y-3">
                  <div className="bg-black border border-[#B6D4F3] rounded-2xl overflow-hidden max-w-[240px] w-full p-1 flex items-center justify-center shadow-[0_12px_30px_rgba(0,0,0,0.6)]">
                    <img
                      src={phonePeConfig!.qrImageUrl}
                      alt="PhonePe QR Scanner"
                      className="w-full h-auto object-contain rounded-xl"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#102A43]">
                      {phonePeConfig!.merchantName}
                    </p>
                    {phonePeConfig!.bankAccountHint && (
                      <p className="text-[11px] font-mono text-[#5A7184] mt-0.5">
                        Receiving Bank: {phonePeConfig!.bankAccountHint}
                      </p>
                    )}
                    {phonePeConfig!.note && (
                      <p className="text-[11px] text-[#5A7184] mt-0.5">
                        {phonePeConfig!.note}
                      </p>
                    )}
                    <p className="text-[11px] text-[#168BFF] mt-1 font-medium">
                      Pay via PhonePe, GPay, Paytm, or FamPay &amp; submit the 12-digit Bank UTR/RRN below.
                    </p>
                  </div>
                  {phonePeConfig!.upiId && (
                    <div className="w-full space-y-2">
                      <div className="w-full bg-white border border-[#CFE2F7] rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-[#102A43] truncate">
                          {phonePeConfig!.upiId}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUpi}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#168BFF] shrink-0 cursor-pointer"
                        >
                          {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedUpi ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      {upiLinks && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 w-full">
                          <a
                            href={upiLinks.phonepe}
                            onClick={() => setPaymentMethod('phonepe')}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-[#CFE2F7] text-[11px] font-semibold text-[#102A43] hover:border-[#168BFF]/50"
                          >
                            PhonePe <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href={upiLinks.gpay}
                            onClick={() => setPaymentMethod('gpay')}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-[#CFE2F7] text-[11px] font-semibold text-[#102A43] hover:border-[#168BFF]/50"
                          >
                            GPay <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href={upiLinks.paytm}
                            onClick={() => setPaymentMethod('paytm')}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-[#CFE2F7] text-[11px] font-semibold text-[#102A43] hover:border-[#168BFF]/50"
                          >
                            Paytm <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href={upiLinks.genericUpi}
                            onClick={() => setPaymentMethod('fampay')}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-[#CFE2F7] text-[11px] font-semibold text-[#102A43] hover:border-[#168BFF]/50"
                          >
                            FamPay / UPI <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* App Paid From selector */}
                <div>
                  <label className="block text-[11px] text-[#5A7184] mb-1">
                    App You Paid With
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(
                      [
                        ['phonepe', 'PhonePe'],
                        ['gpay', 'GPay'],
                        ['paytm', 'Paytm'],
                        ['fampay', 'FamPay'],
                        ['upi_qr', 'Other'],
                      ] as Array<[PaymentMethod, string]>
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMethod(m)}
                        className={`py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          paymentMethod === m
                            ? 'bg-[#E0F2FE] border-[#168BFF] text-[#168BFF]'
                            : 'bg-[#F4F9FF] border-[#CFE2F7] text-[#5A7184] hover:text-[#102A43]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {!isVerified && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900">
                    Please verify your email address (check banner above) before submitting an Add Money request.
                  </div>
                )}

                {/* UTR + Optional Proof */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] text-[#5A7184] mb-1">
                      12-Digit Bank UTR / UPI Reference ID
                    </label>
                    <input
                      type="text"
                      required
                      minLength={6}
                      maxLength={64}
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="Enter 12-digit Bank UTR / RRN"
                      className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase"
                    />
                    {refCheck && (
                      <p
                        className={`text-[11px] mt-1 ${
                          !refCheck.valid
                            ? 'text-rose-600'
                            : refCheck.kind === 'npci_rrn'
                              ? 'text-[#168BFF]'
                              : 'text-amber-800'
                        }`}
                      >
                        {refCheck.hint}
                      </p>
                    )}
                  </div>

                  <label className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#F4F9FF] border border-[#CFE2F7] text-xs font-semibold text-[#102A43] hover:border-[#38BDF8] cursor-pointer">
                    <Upload className="w-4 h-4 text-[#168BFF]" />
                    <span className="truncate">
                      {proofFile ? proofFile.name : 'Upload Screenshot (Recommended for FamPay / UPI)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        setProofFile(e.target.files?.[0] || null);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submittingTopup || !isVerified}
                  className="w-full py-3.5 px-4 rounded-full cz-grad-brand text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide hover:opacity-95 shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {submittingTopup
                    ? 'Submitting...'
                    : `Proceed & Submit ${formatRupees(addAmount || 0)}`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* BOTTOM SHEET / MODAL: WITHDRAW TO UPI */}
      {activeSheet === 'withdraw' && (
        <div
          className="fixed inset-0 z-50 bg-[#102A43]/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveSheet('none')}
        >
          <div
            className="relative overflow-hidden w-full max-w-md bg-white/95 backdrop-blur-xl border-t sm:border border-[#4F46E5]/25 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="hidden sm:block absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
            <div className="w-10 h-1 rounded-full cz-rainbow-bar mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-extrabold tracking-wide uppercase cz-text-gradient-brand">
                  Withdraw to UPI
                </h3>
                <p className="text-xs text-[#4A607A] mt-0.5">
                  Withdrawable:{' '}
                  <strong className="font-mono text-[#102A43]">
                    {formatRupees(withdrawableBalance)}
                  </strong>{' '}
                  · Min ₹10
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Close"
                className="p-1.5 rounded-lg bg-[#F4F9FF] text-[#5A7184] hover:text-[#102A43] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isVerified && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900">
                Please verify your email address (check banner above) before requesting a withdrawal.
              </div>
            )}

            {withdrawableBalance < 10 && (
              <div className="rounded-xl bg-[#F4F9FF] border border-[#CFE2F7] p-3 text-xs text-[#5A7184]">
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
                      className={`py-2 rounded-lg font-mono text-xs font-bold border transition-colors disabled:opacity-35 cursor-pointer ${
                        withdrawAmount === amt
                          ? 'bg-amber-100 border-amber-400 text-amber-800'
                          : 'bg-[#F4F9FF] border-[#CFE2F7] text-[#102A43] hover:border-[#93C5FD]'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(Math.min(50000, withdrawableBalance))}
                    className={`py-2 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer ${
                      withdrawAmount === Math.min(50000, withdrawableBalance)
                        ? 'bg-amber-100 border-amber-400 text-amber-800'
                        : 'bg-[#F4F9FF] border-[#CFE2F7] text-[#168BFF] hover:border-[#93C5FD]'
                    }`}
                  >
                    MAX
                  </button>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-[#5A7184] mb-1">Amount (₹)</label>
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
                  className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-[#102A43]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#5A7184] mb-1">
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
                  className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-3.5 py-2.5 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#5A7184] mb-1">
                  Account Holder Name (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={withdrawName}
                  onChange={(e) => setWithdrawName(e.target.value)}
                  placeholder="Name on PhonePe / bank"
                  className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>

              <p className="text-[11px] text-[#5A7184]">
                Manual UPI verification: payouts are settled manually after check, and the requested amount is reserved immediately.
              </p>

              <button
                type="submit"
                disabled={submittingWithdraw || withdrawableBalance < 10 || !isVerified}
                className="w-full py-3.5 px-4 rounded-full cz-grad-brand text-white font-extrabold text-xs sm:text-sm uppercase tracking-wide hover:opacity-95 shadow-md disabled:opacity-50 cursor-pointer"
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
