import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Crosshair,
  Crown,
  Eye,
  EyeOff,
  IndianRupee,
  Landmark,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getPlatformSettings,
  updatePlatformSettings,
  writeAdminAuditLog,
} from '../services/adminService';
import {
  adminReviewKillRewardRequest,
  listKillRewardRequests,
  subscribeKillRewardRequests,
} from '../services/killRewardService';
import {
  GatewayCapabilities,
  fetchGatewayCapabilities,
  isCreditedTopupStatus,
  isPendingTopupStatus,
} from '../services/paymentGatewayService';
import {
  DEFAULT_BANK_ACCOUNT_HINT,
  DEFAULT_PHONEPE_MERCHANT,
  DEFAULT_PHONEPE_NOTE,
  DEFAULT_PHONEPE_QR_URL,
  deletePhonePeConfig,
  getPhonePeConfig,
  isActiveWithdrawalStatus,
  isPaidWithdrawalStatus,
  isReleasedWithdrawalStatus,
  isSafeImageUrl,
  maskUpiId,
  runLiveWalletReconciliation,
  savePhonePeConfig,
  subscribeAllTopupRequests,
  subscribeAllWithdrawalRequests,
  subscribePhonePeConfig,
  superAdminListTopupRequests,
  superAdminListWithdrawalRequests,
  superAdminReverseTopupRequest,
  superAdminReviewTopupRequest,
  superAdminReviewWithdrawalRequest,
} from '../services/walletService';
import {
  KillRewardRequest,
  KillRewardStatus,
  PaymentProviderMode,
  WalletTopupRequest,
  WalletWithdrawalRequest,
} from '../types';
import { formatDateTime, formatRupees, getErrorMessage } from '../utils/format';
import { WalletReconciliationReport } from '../utils/walletAudit';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';
import { SuperAdminContactCard } from '../components/admin/SuperAdminContactCard';

export const SuperAdminPage: React.FC = () => {
  const { isSuperAdmin, profile, privateAccount, refreshSession } = useAuth();
  const { showToast, confirm } = useToast();

  const [topupRequests, setTopupRequests] = useState<WalletTopupRequest[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WalletWithdrawalRequest[]>([]);
  const [killRewardRequests, setKillRewardRequests] = useState<KillRewardRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // Direct UPI & Payment Gateway Settings (Owner / Super Admin Exclusive)
  const [qrImageUrl, setQrImageUrl] = useState(DEFAULT_PHONEPE_QR_URL);
  const [upiId, setUpiId] = useState('');
  const [merchantName, setMerchantName] = useState(DEFAULT_PHONEPE_MERCHANT);
  const [bankAccountHint, setBankAccountHint] = useState(DEFAULT_BANK_ACCOUNT_HINT);
  const [paymentNote, setPaymentNote] = useState(DEFAULT_PHONEPE_NOTE);
  const [verificationMode, setVerificationMode] = useState<PaymentProviderMode>('manual_upi');
  const [minRechargeAmount, setMinRechargeAmount] = useState(10);
  const [maxRechargeAmount, setMaxRechargeAmount] = useState(50000);
  const [rechargeFeeFlat, setRechargeFeeFlat] = useState(0);
  const [rechargeFeePercent, setRechargeFeePercent] = useState(0);
  const [upiIntentEnabled, setUpiIntentEnabled] = useState(true);
  const [gatewayCaps, setGatewayCaps] = useState<GatewayCapabilities | null>(null);
  const [scannerEnabled, setScannerEnabled] = useState(true);
  const [savingScanner, setSavingScanner] = useState(false);

  // Top-up & Withdrawal Request Review
  const [requestFilter, setRequestFilter] = useState<
    'pending' | 'approved' | 'rejected' | 'reversed' | 'all'
  >('pending');
  const [topupSearch, setTopupSearch] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState<
    'active' | 'processing' | 'paid' | 'released' | 'all'
  >('active');
  const [withdrawalSearch, setWithdrawalSearch] = useState('');
  const [revealedUpiIds, setRevealedUpiIds] = useState<Record<string, boolean>>({});
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});
  const [reversalReasonMap, setReversalReasonMap] = useState<Record<string, string>>({});
  const [payoutUtrMap, setPayoutUtrMap] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  // Per-Kill Rewards Payout Queue (Owner Review -> Credit Player Wallet -> Withdraw)
  const [krFilter, setKrFilter] = useState<'all' | KillRewardStatus>('pending');
  const [krTournamentFilter, setKrTournamentFilter] = useState('all');
  const [krSearch, setKrSearch] = useState('');
  const [krNotesMap, setKrNotesMap] = useState<Record<string, string>>({});
  const [reviewingKrId, setReviewingKrId] = useState<string | null>(null);

  // Owner Wallet Reconciliation Audit
  const [auditReport, setAuditReport] = useState<WalletReconciliationReport | null>(null);
  const [runningAudit, setRunningAudit] = useState(false);

  // Platform settings
  const [platformName, setPlatformName] = useState('CLUTCHZONE');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowRegistrations, setAllowRegistrations] = useState(true);
  const [defaultKillPoints, setDefaultKillPoints] = useState(10);
  const [defaultBonusPoints, setDefaultBonusPoints] = useState(25);
  const [supportedGamesText, setSupportedGamesText] = useState('Free Fire');

  const loadSuperAdmin = async () => {
    setLoading(true);
    try {
      const [settings, phonePeCfg, reqList, wdrList, krList] = await Promise.all([
        getPlatformSettings(),
        getPhonePeConfig(),
        superAdminListTopupRequests(120),
        superAdminListWithdrawalRequests(120),
        listKillRewardRequests(150).catch(() => [] as KillRewardRequest[]),
      ]);
      setTopupRequests(reqList);
      setWithdrawalRequests(wdrList);
      setKillRewardRequests(krList);
      if (settings) {
        setPlatformName(settings.platformName);
        setMaintenanceMode(settings.maintenanceMode);
        setAllowRegistrations(settings.allowRegistrations);
        setDefaultKillPoints(settings.defaultKillPoints);
        setDefaultBonusPoints(settings.defaultBonusPoints);
        setSupportedGamesText((settings.supportedGames || ['Free Fire']).join(', '));
      }
      if (phonePeCfg) {
        setQrImageUrl(phonePeCfg.qrImageUrl || DEFAULT_PHONEPE_QR_URL);
        setUpiId(phonePeCfg.upiId || '');
        setMerchantName(phonePeCfg.merchantName || DEFAULT_PHONEPE_MERCHANT);
        setBankAccountHint(phonePeCfg.bankAccountHint || DEFAULT_BANK_ACCOUNT_HINT);
        setPaymentNote(phonePeCfg.note || DEFAULT_PHONEPE_NOTE);
        setVerificationMode(phonePeCfg.verificationMode || 'manual_upi');
        setMinRechargeAmount(phonePeCfg.minAmount ?? 10);
        setMaxRechargeAmount(phonePeCfg.maxAmount ?? 50000);
        setRechargeFeeFlat(phonePeCfg.feeFlat ?? 0);
        setRechargeFeePercent(phonePeCfg.feePercent ?? 0);
        setUpiIntentEnabled(phonePeCfg.upiIntentEnabled !== false);
        setScannerEnabled(Boolean(phonePeCfg.enabled));
      }
      void fetchGatewayCapabilities().then(setGatewayCaps);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load owner console data.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isSuperAdmin) return;
    void loadSuperAdmin();

    const unsubCfg = subscribePhonePeConfig((cfg) => {
      setQrImageUrl(cfg.qrImageUrl || DEFAULT_PHONEPE_QR_URL);
      setUpiId(cfg.upiId || '');
      setMerchantName(cfg.merchantName || DEFAULT_PHONEPE_MERCHANT);
      setBankAccountHint(cfg.bankAccountHint || DEFAULT_BANK_ACCOUNT_HINT);
      setPaymentNote(cfg.note || DEFAULT_PHONEPE_NOTE);
      setVerificationMode(cfg.verificationMode || 'manual_upi');
      setMinRechargeAmount(cfg.minAmount ?? 10);
      setMaxRechargeAmount(cfg.maxAmount ?? 50000);
      setRechargeFeeFlat(cfg.feeFlat ?? 0);
      setRechargeFeePercent(cfg.feePercent ?? 0);
      setUpiIntentEnabled(cfg.upiIntentEnabled !== false);
      setScannerEnabled(Boolean(cfg.enabled));
    });
    const unsubTopups = subscribeAllTopupRequests((items) => {
      setTopupRequests(items);
    }, 120);
    const unsubWithdrawals = subscribeAllWithdrawalRequests((items) => {
      setWithdrawalRequests(items);
    }, 120);
    const unsubKillRewards = subscribeKillRewardRequests((items) => {
      setKillRewardRequests(items);
    }, 150);

    return () => {
      unsubCfg();
      unsubTopups();
      unsubWithdrawals();
      unsubKillRewards();
    };
  }, [isSuperAdmin]);

  if (!isSuperAdmin || !profile) {
    return (
      <EmptyState
        title="Owner / Super Admin Access Only"
        description="Only the verified platform Owner (Super Admin) can manage direct UPI payment settings, approve wallet deposits, or change admin roles."
        action={
          <Link
            to="/"
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#0284C7] text-white font-bold text-sm"
          >
            Return to Home
          </Link>
        }
      />
    );
  }

  const handleSavePhonePeScanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingScanner(true);
    try {
      await savePhonePeConfig({
        superAdminUid: profile.uid,
        qrImageUrl: qrImageUrl || DEFAULT_PHONEPE_QR_URL,
        upiId,
        merchantName,
        bankAccountHint,
        note: paymentNote,
        verificationMode,
        minAmount: minRechargeAmount,
        maxAmount: maxRechargeAmount,
        feeFlat: rechargeFeeFlat,
        feePercent: rechargeFeePercent,
        upiIntentEnabled,
        qrFallbackEnabled: false,
        enabled: scannerEnabled,
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'update_payment_settings',
        targetType: 'paymentSettings',
        targetId: 'phonepe',
        details: `mode=${verificationMode}, limits=${minRechargeAmount}-${maxRechargeAmount}, fee=${rechargeFeeFlat}+${rechargeFeePercent}%, intent=${upiIntentEnabled}, enabled=${scannerEnabled}, upi=${upiId || 'none'}`,
      });
      showToast('Payment settings saved and live in player wallets.', 'success');
      await loadSuperAdmin();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save payment settings.'), 'error');
    } finally {
      setSavingScanner(false);
    }
  };

  const handleDeletePhonePeScanner = async () => {
    const ok = await confirm({
      title: 'Disable Add Money',
      message: 'Disable direct UPI Add Money in player wallets?',
      confirmLabel: 'Disable',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deletePhonePeConfig(profile.uid);
      setScannerEnabled(false);
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'disable_payment_settings',
        targetType: 'paymentSettings',
        targetId: 'phonepe',
        details: 'Disabled direct UPI Add Money config',
      });
      showToast('Add Money disabled in player wallets.', 'info');
      await loadSuperAdmin();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to disable Add Money.'), 'error');
    }
  };

  const handleReviewTopup = async (
    req: WalletTopupRequest,
    decision: 'approved' | 'rejected'
  ) => {
    if (decision === 'approved') {
      const ok = await confirm({
        title: 'Confirm Bank Deposit Received',
        message: `Verify ${formatRupees(req.amount)} (UTR: ${req.utrNumber}) settled into ${bankAccountHint || 'your linked bank account'} before crediting @${req.username}'s wallet.`,
        confirmLabel: `Approve & Credit ${formatRupees(req.amount)}`,
      });
      if (!ok) return;
    }

    setReviewingId(req.id);
    try {
      const reason = rejectReasonMap[req.id] || '';
      const newBalance = await superAdminReviewTopupRequest({
        request: req,
        decision,
        superAdminUid: profile.uid,
        rejectionReason: reason,
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: decision === 'approved' ? 'approve_phonepe_topup' : 'reject_phonepe_topup',
        targetType: 'walletTopupRequest',
        targetId: req.id,
        details: `${decision.toUpperCase()} ₹${req.amount} for @${req.username} (UTR: ${req.utrNumber})${
          newBalance !== null ? ` -> Balance ₹${newBalance}` : ''
        }`,
      });
      showToast(
        decision === 'approved'
          ? `Approved! Credited ${formatRupees(req.amount)} to @${req.username}.`
          : `Rejected deposit request from @${req.username}.`,
        decision === 'approved' ? 'success' : 'info'
      );
      await Promise.all([loadSuperAdmin(), refreshSession()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to process request.'), 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleReverseTopup = async (req: WalletTopupRequest) => {
    const reason = (reversalReasonMap[req.id] || '').trim();
    if (reason.length < 5) {
      showToast('Enter a reversal reason (at least 5 characters) first.', 'error');
      return;
    }
    const ok = await confirm({
      title: 'Reverse Credited Deposit',
      message: `Deduct ${formatRupees(req.amount)} back from @${req.username}'s wallet and mark UTR ${req.utrNumber} as REVERSED?`,
      confirmLabel: `Reverse ${formatRupees(req.amount)}`,
      destructive: true,
    });
    if (!ok) return;

    setReviewingId(req.id);
    try {
      const nextBal = await superAdminReverseTopupRequest({
        request: req,
        superAdminUid: profile.uid,
        reason,
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'reverse_topup_credit',
        targetType: 'walletTopupRequest',
        targetId: req.id,
        details: `REVERSED ₹${req.amount} for @${req.username} (UTR: ${req.utrNumber}): ${reason} -> Balance ₹${nextBal}`,
      });
      showToast(`Reversed ${formatRupees(req.amount)} from @${req.username}.`, 'info');
      await Promise.all([loadSuperAdmin(), refreshSession()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not reverse credit.'), 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleRunAudit = async () => {
    setRunningAudit(true);
    try {
      const report = await runLiveWalletReconciliation();
      setAuditReport(report);
      showToast(
        report.healthy
          ? 'Wallet reconciliation passed with 0 anomalies.'
          : `Reconciliation flagged ${report.balanceMismatches.length + report.anomalies.length} issue(s).`,
        report.healthy ? 'success' : 'info'
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to run wallet reconciliation.'), 'error');
    } finally {
      setRunningAudit(false);
    }
  };

  const handleReviewWithdrawal = async (
    req: WalletWithdrawalRequest,
    decision: 'processing' | 'paid' | 'rejected' | 'failed' | 'reversed'
  ) => {
    const cleanUtr = (payoutUtrMap[req.id] || '').trim();
    const cleanReason =
      decision === 'reversed'
        ? (reversalReasonMap[req.id] || '').trim()
        : (rejectReasonMap[req.id] || '').trim();
    const maskedUpi = req.maskedUpiId || maskUpiId(req.upiId);

    if (decision === 'paid') {
      if (cleanUtr.length < 6) {
        showToast(
          'Enter the verified bank/UPI payout UTR or reference (at least 6 characters) before marking Paid.',
          'error'
        );
        return;
      }
      const ok = await confirm({
        title: 'Confirm UPI Withdrawal Payout',
        message: `Confirm ${formatRupees(req.amount)} was transferred to ${req.upiId} (@${req.username}) with UTR ${cleanUtr}?`,
        confirmLabel: `Mark Paid (${formatRupees(req.amount)})`,
      });
      if (!ok) return;
    }

    if (decision === 'rejected' || decision === 'failed' || decision === 'reversed') {
      if (decision === 'reversed' && cleanReason.length < 5) {
        showToast('Enter a reversal reason (at least 5 characters) first.', 'error');
        return;
      }
      const ok = await confirm({
        title:
          decision === 'reversed'
            ? 'Reverse Paid Withdrawal'
            : decision === 'failed'
              ? 'Mark Withdrawal Failed & Release Funds'
              : 'Reject Withdrawal & Release Funds',
        message: `Mark @${req.username}'s ${formatRupees(req.amount)} withdrawal as ${decision.toUpperCase()}? ${
          req.fundsReserved || decision === 'reversed'
            ? 'The amount will be returned automatically to their available wallet balance.'
            : ''
        }`,
        confirmLabel: `Confirm ${decision.toUpperCase()}`,
        destructive: true,
      });
      if (!ok) return;
    }

    setReviewingId(req.id);
    try {
      const newBalance = await superAdminReviewWithdrawalRequest({
        request: req,
        decision,
        superAdminUid: profile.uid,
        payoutUtr: cleanUtr,
        rejectionReason: cleanReason,
      });
      const nextState =
        decision === 'processing'
          ? 'PROCESSING'
          : decision === 'paid'
            ? 'PAID'
            : decision.toUpperCase();
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: `withdrawal_${decision}`,
        targetType: 'walletWithdrawalRequest',
        targetId: req.id,
        previousState: req.status,
        newState: nextState,
        details: `${nextState} ₹${req.amount} to ${maskedUpi} (@${req.username})${
          cleanUtr ? ` · UTR=${cleanUtr}` : ''
        }${cleanReason ? ` · ${cleanReason}` : ''}${
          newBalance !== null ? ` -> Balance ₹${newBalance}` : ''
        }`,
      });
      showToast(
        decision === 'paid'
          ? `Withdrawal marked PAID (${formatRupees(req.amount)}).`
          : decision === 'processing'
            ? `Withdrawal moved to PROCESSING for @${req.username}.`
            : `Withdrawal marked ${nextState} & funds released to @${req.username}.`,
        decision === 'paid' || decision === 'processing' ? 'success' : 'info'
      );
      await Promise.all([loadSuperAdmin(), refreshSession()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to process withdrawal.'), 'error');
    } finally {
      setReviewingId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const games = supportedGamesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await updatePlatformSettings(profile.uid, {
        platformName,
        maintenanceMode,
        allowRegistrations,
        defaultKillPoints,
        defaultBonusPoints,
        supportedGames: games.length ? games : ['Free Fire'],
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'update_platform_settings',
        targetType: 'platformSettings',
        targetId: 'global',
        details: `maintenance=${maintenanceMode}, allowReg=${allowRegistrations}`,
      });
      showToast('Global platform settings saved.', 'success');
      await loadSuperAdmin();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update settings.'), 'error');
    }
  };

  const pendingTopupsCount = topupRequests.filter((r) => isPendingTopupStatus(r.status)).length;
  const pendingWithdrawalsCount = withdrawalRequests.filter((r) =>
    isActiveWithdrawalStatus(r.status)
  ).length;
  const visibleTopups = topupRequests.filter((r) => {
    if (requestFilter === 'pending' && !isPendingTopupStatus(r.status)) return false;
    if (requestFilter === 'approved' && !isCreditedTopupStatus(r.status)) return false;
    if (requestFilter === 'rejected' && r.status !== 'rejected' && r.status !== 'failed')
      return false;
    if (requestFilter === 'reversed' && r.status !== 'reversed' && r.status !== 'refunded')
      return false;
    if (topupSearch.trim()) {
      const needle = topupSearch.trim().toLowerCase();
      return (
        r.username.toLowerCase().includes(needle) ||
        r.utrNumber.toLowerCase().includes(needle) ||
        (r.note || '').toLowerCase().includes(needle)
      );
    }
    return true;
  });

  const visibleWithdrawals = withdrawalRequests.filter((r) => {
    if (withdrawalFilter === 'active' && !isActiveWithdrawalStatus(r.status)) return false;
    if (
      withdrawalFilter === 'processing' &&
      String(r.status).toUpperCase() !== 'PROCESSING'
    )
      return false;
    if (withdrawalFilter === 'paid' && !isPaidWithdrawalStatus(r.status)) return false;
    if (withdrawalFilter === 'released' && !isReleasedWithdrawalStatus(r.status)) return false;
    if (withdrawalSearch.trim()) {
      const q = withdrawalSearch.trim().toLowerCase();
      return (
        r.username.toLowerCase().includes(q) ||
        r.upiId.toLowerCase().includes(q) ||
        (r.payoutUtr || '').toLowerCase().includes(q) ||
        (r.providerReference || '').toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleReviewKillReward = async (
    req: KillRewardRequest,
    decision: 'approve' | 'reject' | 'request_correction'
  ) => {
    const note = (krNotesMap[req.id] || '').trim();
    if (decision === 'approve') {
      const ok = await confirm({
        title: 'Pay Per-Kill Reward to Wallet',
        message: `Credit ${formatRupees(req.rewardAmount)} (${req.verifiedKills} kills × ₹${req.perKillRateInr}) to ${req.playerName}'s wallet for ${req.tournamentName}? They can withdraw it immediately after payout.`,
        confirmLabel: `Pay ${formatRupees(req.rewardAmount)}`,
      });
      if (!ok) return;
    } else if (note.length < 3) {
      showToast('Enter a short reason/note (at least 3 characters) first.', 'error');
      return;
    }

    setReviewingKrId(req.id);
    try {
      await adminReviewKillRewardRequest({
        request: req,
        decision,
        adminUid: profile.uid,
        adminEmail: privateAccount?.email || 'super_admin',
        adminRole: 'super_admin',
        adminNotes: note,
      });
      setKrNotesMap((prev) => ({ ...prev, [req.id]: '' }));
      showToast(
        decision === 'approve'
          ? `Paid ${formatRupees(req.rewardAmount)} to ${req.playerName}'s wallet. Ready to withdraw!`
          : decision === 'reject'
            ? `Rejected kill reward for ${req.playerName}.`
            : `Correction requested for ${req.playerName}.`,
        decision === 'approve' ? 'success' : 'info'
      );
      await Promise.all([loadSuperAdmin(), refreshSession()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to process kill reward.'), 'error');
    } finally {
      setReviewingKrId(null);
    }
  };

  const pendingKrRequests = killRewardRequests.filter(
    (k) => k.status === 'pending' || k.status === 'correction_requested'
  );
  const pendingKrTotalInr = pendingKrRequests.reduce((sum, k) => sum + (k.rewardAmount || 0), 0);
  const paidKrTotalInr = killRewardRequests
    .filter((k) => k.status === 'paid')
    .reduce((sum, k) => sum + (k.rewardAmount || 0), 0);
  const krTournaments = Array.from(
    new Map(killRewardRequests.map((k) => [k.tournamentId, k.tournamentName])).entries()
  );
  const visibleKillRewards = killRewardRequests.filter((k) => {
    if (krFilter !== 'all' && k.status !== krFilter) return false;
    if (krTournamentFilter !== 'all' && k.tournamentId !== krTournamentFilter) return false;
    if (krSearch.trim()) {
      const q = krSearch.trim().toLowerCase();
      return (
        k.playerName.toLowerCase().includes(q) ||
        k.participantName.toLowerCase().includes(q) ||
        k.tournamentName.toLowerCase().includes(q) ||
        (k.gameUid || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-8">
      <div className="cz-glow-card relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-glow-line" />
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-xl cz-glow-btn text-white flex items-center justify-center shrink-0 shadow-md">
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#7DD3FC]">
              Owner Exclusive Controls
            </p>
            <h2 className="font-display text-3xl font-extrabold text-white">
              Owner &amp; Super Admin Control
            </h2>
            <p className="text-xs text-sky-100/85 mt-0.5">
              Direct UPI settings, deposit approvals, withdrawals &amp; platform controls
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadSuperAdmin()}
          className="inline-flex items-center gap-2 self-start px-3.5 py-2 rounded-xl bg-white/14 border border-white/28 backdrop-blur-sm text-xs font-bold text-white hover:bg-white/22 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#7DD3FC]" />
          Refresh
        </button>
      </div>

      {/* Owner Live Payment & Payout Alerts */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="cz-glow-card relative overflow-hidden rounded-2xl p-4 flex items-center justify-between gap-2 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-amber-500" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">
              Deposits
            </p>
            <p className="font-mono text-2xl font-extrabold text-amber-300 mt-0.5 tabular-nums">
              {pendingTopupsCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-950/35 text-amber-300 flex items-center justify-center shrink-0">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>
        <div className="cz-glow-card relative overflow-hidden rounded-2xl p-4 flex items-center justify-between gap-2 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#38BDF8] to-[#2563EB]" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">
              Kill Payouts
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#38BDF8] mt-0.5 tabular-nums">
              {pendingKrRequests.length}
            </p>
            <p className="text-[10px] font-mono text-slate-400 tabular-nums">
              {formatRupees(pendingKrTotalInr)} due
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white flex items-center justify-center shrink-0">
            <Crosshair className="w-5 h-5" />
          </div>
        </div>
        <div className="cz-glow-card relative overflow-hidden rounded-2xl p-4 flex items-center justify-between gap-2 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#4F46E5] to-[#7C3AED]" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-300 font-bold">
              Withdrawals
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#7DD3FC] mt-0.5 tabular-nums">
              {pendingWithdrawalsCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] text-white flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
        </div>
        <div className="cz-glow-card relative overflow-hidden rounded-2xl p-4 flex flex-col justify-center shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#0284C7]" />
          <p className="text-[11px] uppercase tracking-wider text-[#7DD3FC] font-bold">
            Payout Mode
          </p>
          <p className="text-xs text-slate-100 font-extrabold mt-0.5">
            Direct UPI
          </p>
          <p className="text-[10px] text-slate-300 truncate">
            {bankAccountHint || 'Linked Bank'}
          </p>
        </div>
      </section>

      {loading ? (
        <SkeletonRows rows={6} />
      ) : (
        <>
          {/* EXCLUSIVE DIRECT UPI & DEPOSIT APPROVALS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Direct UPI & Payment Gateway Config */}
            <form
              onSubmit={handleSavePhonePeScanner}
              className="lg:col-span-5 cz-glow-card relative overflow-hidden rounded-2xl p-5 space-y-4 h-fit"
            >
              <div className="absolute inset-x-0 top-0 h-1 cz-glow-line" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-slate-100 flex items-center gap-2">
                  <IndianRupee className="w-5 h-5 text-[#7DD3FC]" />
                  Direct UPI &amp; Payment Settings
                </h3>
                <span className="text-[11px] font-semibold text-[#7DD3FC]">Owner Only</span>
              </div>
              <p className="text-xs text-slate-400">
                Configure merchant UPI ID, recharge limits, optional convenience fees, and gateway verification mode.
              </p>

              {/* Server Gateway Readiness Status (No Secrets Exposed) */}
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-[11px] space-y-1 ${
                  gatewayCaps?.gatewayConfigured
                    ? 'bg-[#0369A1]/22 border-[#38BDF8]/35 text-[#E0F2FE]'
                    : 'bg-amber-950/35 border-amber-400/30 text-amber-200'
                }`}
              >
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  {gatewayCaps?.gatewayConfigured
                    ? `Gateway Ready: ${gatewayCaps.activeProvider.toUpperCase()}`
                    : 'Gateway Keys Not Configured — Direct UPI Intent Active'}
                </p>
                <p className="opacity-85">
                  {gatewayCaps?.gatewayConfigured
                    ? 'Server-side order creation and webhook signature verification are active.'
                    : 'Add RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET (or Cashfree equivalents) in server Secrets to enable automated gateway orders.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Receiver / Merchant Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={merchantName}
                    onChange={(e) => setMerchantName(e.target.value)}
                    placeholder="CLUTCHZONE"
                    className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">PhonePe UPI ID (Optional)</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@ybl"
                    className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Linked Bank Account Hint
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={bankAccountHint}
                    onChange={(e) => setBankAccountHint(e.target.value)}
                    placeholder="Indian Bank (...5575)"
                    className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Player Instructions</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="Pay securely using your preferred UPI app. Status updates automatically once verified."
                    className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Verification Mode
                  </label>
                  <select
                    value={verificationMode}
                    onChange={(e) => setVerificationMode(e.target.value as PaymentProviderMode)}
                    className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs font-semibold text-slate-100"
                  >
                    <option value="manual_upi">Direct UPI Intent + Bank Verify</option>
                    <option value="razorpay">Razorpay Gateway Auto-Verify</option>
                    <option value="cashfree">Cashfree Gateway Auto-Verify</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Min (₹)</label>
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      value={minRechargeAmount}
                      onChange={(e) =>
                        setMinRechargeAmount(Math.max(1, Math.min(50000, Math.trunc(Number(e.target.value) || 1))))
                      }
                      className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Max (₹)</label>
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      value={maxRechargeAmount}
                      onChange={(e) =>
                        setMaxRechargeAmount(Math.max(minRechargeAmount, Math.min(50000, Math.trunc(Number(e.target.value) || 100))))
                      }
                      className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-2.5 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Flat Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={rechargeFeeFlat}
                    onChange={(e) =>
                      setRechargeFeeFlat(Math.max(0, Math.min(500, Math.trunc(Number(e.target.value) || 0))))
                    }
                    className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Fee Percent (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step="0.1"
                    value={rechargeFeePercent}
                    onChange={(e) =>
                      setRechargeFeePercent(Math.max(0, Math.min(10, Number(e.target.value) || 0)))
                    }
                    className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-0.5">
                <label className="flex items-center gap-2 text-xs text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scannerEnabled}
                    onChange={(e) => setScannerEnabled(e.target.checked)}
                    className="accent-[#38BDF8]"
                  />
                  Enable Add Money in Player Wallets
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={upiIntentEnabled}
                    onChange={(e) => setUpiIntentEnabled(e.target.checked)}
                    className="accent-[#38BDF8]"
                  />
                  Enable Direct UPI App Launch (GPay, PhonePe, Paytm, BHIM)
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingScanner}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0284C7] text-white font-bold text-sm hover:bg-[#0369A1] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingScanner ? 'Saving...' : 'Save Payment Settings'}
                </button>
                {scannerEnabled && (
                  <button
                    type="button"
                    onClick={handleDeletePhonePeScanner}
                    aria-label="Disable Direct UPI Add Money"
                    className="p-2.5 rounded-lg bg-[#7F1D1D]/25 text-[#FCA5A5] hover:bg-rose-600/25 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>

            {/* Wallet Deposit Requests Queue */}
            <section className="lg:col-span-7 bg-[#0B1426] border border-[#38BDF8]/18 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-100 flex items-center gap-2">
                    <IndianRupee className="w-5 h-5 text-[#7DD3FC]" />
                    UPI Deposit Requests ({pendingTopupsCount} Pending)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Check {bankAccountHint || 'your bank statement'} before approving — PhonePe, GPay, Paytm &amp; FamPay all settle directly into your bank.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg self-start">
                  {(
                    [
                      ['pending', `Pending (${pendingTopupsCount})`],
                      ['approved', 'Approved'],
                      ['rejected', 'Rejected'],
                      ['reversed', 'Reversed'],
                      ['all', `All (${topupRequests.length})`],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRequestFilter(val)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        requestFilter === val
                          ? 'bg-[#0284C7] text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={topupSearch}
                  onChange={(e) => setTopupSearch(e.target.value)}
                  placeholder="Search deposits by @username, UTR, or note..."
                  className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100"
                />
              </div>

              {visibleTopups.length === 0 ? (
                <div className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-xl p-8 text-center">
                  <p className="text-sm font-semibold text-slate-100">
                    No Matching Deposit Requests
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Player UPI payments matching the selected status or search will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {visibleTopups.map((req) => (
                    <div
                      key={req.id}
                      className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-mono text-lg font-bold text-[#7DD3FC]">
                              {formatRupees(req.amount)}
                            </span>
                            <span className="text-sm font-semibold text-slate-100">
                              @{req.username}
                            </span>
                            <StatusLabel status={req.status} />
                            {req.paymentMethod && (
                              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#0B1426] border border-[#38BDF8]/22 text-slate-400">
                                {req.paymentMethod}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-slate-400 mt-1">
                            UTR: <strong className="text-slate-100">{req.utrNumber}</strong> ·{' '}
                            {formatDateTime(req.createdAt)}
                          </p>
                          {req.note && (
                            <p className="text-xs text-slate-400 mt-0.5">Note: {req.note}</p>
                          )}
                          {req.rejectionReason && (
                            <p className="text-xs text-[#F87171] mt-0.5">
                              Reason: {req.rejectionReason}
                            </p>
                          )}
                          {Array.isArray(req.statusHistory) && req.statusHistory.length > 0 && (
                            <details className="mt-1.5 text-[11px] text-slate-400">
                              <summary className="cursor-pointer hover:text-slate-100">
                                Status Timeline ({req.statusHistory.length})
                              </summary>
                              <ul className="mt-1 pl-3 border-l border-[#38BDF8]/22 space-y-0.5 font-mono">
                                {req.statusHistory.map((h, i) => (
                                  <li key={i}>
                                    {h.previousStatus} → {h.newStatus} ({h.actorRole}) · {h.reason}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </div>

                        {isSafeImageUrl(req.screenshotUrl) && (
                          <button
                            type="button"
                            onClick={() => setPreviewProofUrl(req.screenshotUrl || null)}
                            className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-lg bg-[#0B1426] border border-[#38BDF8]/22 text-xs font-semibold text-[#7DD3FC] hover:bg-[#0B1730] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Proof
                          </button>
                        )}
                      </div>

                      {isPendingTopupStatus(req.status) && (
                        <div className="pt-2 border-t border-[#38BDF8]/18 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={rejectReasonMap[req.id] || ''}
                            onChange={(e) =>
                              setRejectReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Rejection reason (if rejecting)"
                            className="flex-1 bg-[#0B1426] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewTopup(req, 'approved')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0284C7] text-white font-bold text-xs hover:bg-[#0369A1] disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve {formatRupees(req.amount)}
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewTopup(req, 'rejected')}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#7F1D1D]/35 text-[#FCA5A5] font-semibold text-xs hover:bg-rose-600/30 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {isCreditedTopupStatus(req.status) && (
                        <div className="pt-2 border-t border-[#38BDF8]/18 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={reversalReasonMap[req.id] || ''}
                            onChange={(e) =>
                              setReversalReasonMap((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="Reason to reverse credit (e.g. bank statement shows unpaid)"
                            className="flex-1 bg-[#0B1426] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReverseTopup(req)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7F1D1D]/35 border border-[#F87171]/40 text-[#FCA5A5] font-bold text-xs hover:bg-rose-600/30 disabled:opacity-50 shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reverse Credit
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Per-Kill Rewards Payout Queue (Owner sees all users' kills & ₹ due before paying to wallet) */}
          <section className="bg-[#0B1426] border border-[#38BDF8]/30 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-100 flex items-center gap-2">
                  <Crosshair className="w-5 h-5 text-[#7DD3FC]" />
                  Kill Rewards Payouts ({pendingKrRequests.length} Pending)
                </h3>
                <p className="text-xs text-slate-400">
                  Total Pending: <strong className="font-mono text-[#7DD3FC]">{formatRupees(pendingKrTotalInr)}</strong> · Paid: <strong className="font-mono text-slate-100">{formatRupees(paidKrTotalInr)}</strong>. Paying credits the player&apos;s wallet so they can withdraw right away.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg self-start">
                {(
                  [
                    ['pending', `Pending (${killRewardRequests.filter((k) => k.status === 'pending').length})`],
                    ['paid', 'Paid'],
                    ['correction_requested', 'Correction'],
                    ['rejected', 'Rejected'],
                    ['all', `All (${killRewardRequests.length})`],
                  ] as const
                ).map(([statusKey, label]) => (
                  <button
                    key={statusKey}
                    type="button"
                    onClick={() => setKrFilter(statusKey)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      krFilter === statusKey
                        ? 'bg-[#0284C7] text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={krSearch}
                  onChange={(e) => setKrSearch(e.target.value)}
                  placeholder="Search player, Free Fire UID, or tournament..."
                  className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100"
                />
              </div>
              {krTournaments.length > 0 && (
                <select
                  value={krTournamentFilter}
                  onChange={(e) => setKrTournamentFilter(e.target.value)}
                  className="bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs text-slate-100"
                >
                  <option value="all">All Tournaments ({krTournaments.length})</option>
                  {krTournaments.map(([tid, tname]) => (
                    <option key={tid} value={tid}>
                      {tname}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {visibleKillRewards.length === 0 ? (
              <div className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-xl p-6 text-center">
                <p className="text-sm font-semibold text-slate-100">
                  No Kill Reward Payouts in This View
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Once a tournament result is verified in Admin → Results (with Per-Kill ₹ &gt; 0), every player&apos;s kills and calculated payout will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleKillRewards.map((req) => {
                  const isSelf = req.userId === profile.uid;
                  const reviewable =
                    req.status === 'pending' || req.status === 'correction_requested';
                  return (
                    <div
                      key={req.id}
                      className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-mono text-lg font-bold text-[#7DD3FC]">
                              {formatRupees(req.rewardAmount)}
                            </span>
                            <span className="text-sm font-semibold text-slate-100">
                              {req.playerName}
                            </span>
                            <StatusLabel status={req.status} />
                          </div>
                          <p className="text-xs font-mono text-slate-400 mt-1">
                            <strong className="text-slate-100">
                              {req.verifiedKills} kills × ₹{req.perKillRateInr}
                            </strong>{' '}
                            · {req.tournamentName}
                            {req.matchNumber ? ` (Match #${req.matchNumber})` : ''}
                            {req.gameUid ? ` · UID: ${req.gameUid}` : ''}
                          </p>
                          {req.adminNotes && (
                            <p className="text-xs text-slate-400 mt-0.5">Note: {req.adminNotes}</p>
                          )}
                          {isSelf && reviewable && (
                            <p className="text-[11px] text-amber-300 mt-1">
                              Self-approval blocked: another admin must verify your own kill reward.
                            </p>
                          )}
                        </div>

                        {isSafeImageUrl(req.screenshotUrl) && (
                          <button
                            type="button"
                            onClick={() => setPreviewProofUrl(req.screenshotUrl || null)}
                            className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-lg bg-[#0B1426] border border-[#38BDF8]/22 text-xs font-semibold text-[#7DD3FC] hover:bg-[#0B1730] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Proof
                          </button>
                        )}
                      </div>

                      {reviewable && (
                        <div className="pt-2 border-t border-[#38BDF8]/18 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={krNotesMap[req.id] || ''}
                            onChange={(e) =>
                              setKrNotesMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Note (required only if rejecting or requesting correction)"
                            className="flex-1 bg-[#0B1426] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={reviewingKrId === req.id || isSelf}
                              onClick={() => handleReviewKillReward(req, 'approve')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0284C7] text-white font-bold text-xs hover:bg-[#0369A1] disabled:opacity-40 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Pay {formatRupees(req.rewardAmount)} to Wallet
                            </button>
                            <button
                              type="button"
                              disabled={reviewingKrId === req.id}
                              onClick={() => handleReviewKillReward(req, 'request_correction')}
                              className="px-3 py-2 rounded-lg bg-amber-950/50 text-amber-300 font-semibold text-xs hover:bg-amber-900/60 disabled:opacity-40 cursor-pointer"
                            >
                              Correction
                            </button>
                            <button
                              type="button"
                              disabled={reviewingKrId === req.id}
                              onClick={() => handleReviewKillReward(req, 'reject')}
                              className="px-3 py-2 rounded-lg bg-[#7F1D1D]/35 text-[#FCA5A5] font-semibold text-xs hover:bg-rose-600/30 disabled:opacity-40 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* UPI Withdrawal Requests Queue */}
          <section className="bg-[#0B1426] border border-[#38BDF8]/18 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-100 flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-amber-300" />
                  Player UPI Withdrawal Requests ({pendingWithdrawalsCount} Active)
                </h3>
                <p className="text-xs text-slate-400">
                  Reserved funds are held atomically. Enter the verified payout UTR before marking Paid; failed, rejected, or reversed payouts return funds automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg self-start">
                {(
                  [
                    ['active', `Active (${pendingWithdrawalsCount})`],
                    ['processing', 'Processing'],
                    ['paid', 'Paid'],
                    ['released', 'Failed / Rejected'],
                    ['all', `All (${withdrawalRequests.length})`],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setWithdrawalFilter(val)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      withdrawalFilter === val
                        ? 'bg-[#0284C7] text-white'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={withdrawalSearch}
                onChange={(e) => setWithdrawalSearch(e.target.value)}
                placeholder="Search withdrawals by @username, UPI ID, payout UTR, or request ID..."
                className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100"
              />
            </div>

            {visibleWithdrawals.length === 0 ? (
              <p className="text-xs text-slate-400">No withdrawal requests match the selected filter.</p>
            ) : (
              <div className="space-y-3">
                {visibleWithdrawals.map((req) => {
                  const isRevealed = Boolean(revealedUpiIds[req.id]);
                  const displayedUpi = isRevealed ? req.upiId : req.maskedUpiId || maskUpiId(req.upiId);
                  const active = isActiveWithdrawalStatus(req.status);
                  const paid = isPaidWithdrawalStatus(req.status);
                  const isProcessing = String(req.status).toUpperCase() === 'PROCESSING';
                  return (
                    <div
                      key={req.id}
                      className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-mono text-lg font-bold text-amber-300">
                              {formatRupees(req.amount)}
                            </span>
                            <span className="text-sm font-semibold text-slate-100">
                              @{req.username}
                            </span>
                            <StatusLabel status={paid ? 'paid' : req.status} />
                            {req.fundsReserved && (
                              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#0B1426] border border-[#38BDF8]/22 text-[#7DD3FC]">
                                Held in Reserve
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400 mt-1">
                            <span>
                              UPI: <strong className="text-slate-100">{displayedUpi}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedUpiIds((prev) => ({ ...prev, [req.id]: !isRevealed }))
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B1426] border border-[#38BDF8]/22 text-[10px] text-[#7DD3FC] cursor-pointer"
                            >
                              {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              {isRevealed ? 'Hide' : 'Reveal'}
                            </button>
                            {req.accountName && <span>· {req.accountName}</span>}
                            <span>· {formatDateTime(req.createdAt)}</span>
                          </div>
                          {req.payoutUtr && (
                            <p className="text-xs font-mono text-[#7DD3FC] mt-0.5">
                              Payout UTR: {req.payoutUtr}
                            </p>
                          )}
                          {req.ledgerTransactionId && (
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                              Ledger Ref: {req.ledgerTransactionId}
                            </p>
                          )}
                          {req.rejectionReason && (
                            <p className="text-xs text-[#F87171] mt-0.5">
                              Reason: {req.rejectionReason}
                            </p>
                          )}
                          {Array.isArray(req.statusHistory) && req.statusHistory.length > 0 && (
                            <details className="mt-1.5 text-[11px] text-slate-400">
                              <summary className="cursor-pointer hover:text-slate-100">
                                Withdrawal Status Timeline ({req.statusHistory.length})
                              </summary>
                              <ul className="mt-1 pl-3 border-l border-[#38BDF8]/22 space-y-0.5 font-mono">
                                {req.statusHistory.map((h, idx) => (
                                  <li key={idx}>
                                    {h.previousStatus} → {h.newStatus} ({h.actorRole}) · {h.reason}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          )}
                        </div>
                      </div>

                      {active && (
                        <div className="pt-2 border-t border-[#38BDF8]/18 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={payoutUtrMap[req.id] || ''}
                            onChange={(e) =>
                              setPayoutUtrMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Verified Payout UTR (min 6 chars)"
                            className="sm:w-52 bg-[#0B1426] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={rejectReasonMap[req.id] || ''}
                            onChange={(e) =>
                              setRejectReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Failure / rejection reason"
                            className="flex-1 bg-[#0B1426] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {!isProcessing && (
                              <button
                                type="button"
                                disabled={reviewingId === req.id}
                                onClick={() => handleReviewWithdrawal(req, 'processing')}
                                className="px-3 py-2 rounded-lg bg-amber-950/50 text-amber-300 font-semibold text-xs hover:bg-amber-900/60 disabled:opacity-50 cursor-pointer"
                              >
                                Processing
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewWithdrawal(req, 'paid')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0284C7] text-white font-bold text-xs hover:bg-[#0369A1] disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewWithdrawal(req, 'failed')}
                              className="px-3 py-2 rounded-lg bg-[#7F1D1D]/25 text-[#FCA5A5] font-semibold text-xs hover:bg-rose-600/25 disabled:opacity-50 cursor-pointer"
                            >
                              Fail
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewWithdrawal(req, 'rejected')}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#7F1D1D]/35 text-[#FCA5A5] font-semibold text-xs hover:bg-rose-600/30 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {paid && (
                        <div className="pt-2 border-t border-[#38BDF8]/18 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={reversalReasonMap[req.id] || ''}
                            onChange={(e) =>
                              setReversalReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Reason to reverse payout & credit wallet back (min 5 chars)"
                            className="flex-1 bg-[#0B1426] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReviewWithdrawal(req, 'reversed')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7F1D1D]/35 border border-[#F87171]/40 text-[#FCA5A5] font-bold text-xs hover:bg-rose-600/30 disabled:opacity-50 shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reverse Payout
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Platform Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="bg-[#0B1426] border border-[#38BDF8]/18 rounded-xl p-5 space-y-4"
          >
            <h3 className="font-display text-xl font-bold text-slate-100">
              Global Platform Settings
            </h3>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Platform Title</label>
              <input
                type="text"
                required
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Supported Esports Titles (comma-separated)
              </label>
              <input
                type="text"
                required
                value={supportedGamesText}
                onChange={(e) => setSupportedGamesText(e.target.value)}
                className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Default Kill Pts</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={defaultKillPoints}
                  onChange={(e) => setDefaultKillPoints(Number(e.target.value))}
                  className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Default Bonus Pts</label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={defaultBonusPoints}
                  onChange={(e) => setDefaultBonusPoints(Number(e.target.value))}
                  className="w-full bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowRegistrations}
                  onChange={(e) => setAllowRegistrations(e.target.checked)}
                  className="accent-[#38BDF8]"
                />
                Allow new tournament registrations globally
              </label>
              <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                  className="accent-amber-600"
                />
                Maintenance Mode Flag
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0284C7] text-white font-bold text-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Global Settings
            </button>
          </form>

          {/* Contact Us Page Details */}
          <SuperAdminContactCard />

          {/* Wallet Reconciliation Audit (Read-Only Non-Destructive) */}
          <section className="bg-[#0B1426] border border-[#38BDF8]/18 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#7DD3FC]" />
                  Wallet Reconciliation &amp; Integrity Audit
                </h3>
                <p className="text-xs text-slate-400">
                  Read-only scan comparing wallet balances, immutable ledger totals, duplicate UTRs, and approved deposits/withdrawals. Never mutates balances.
                </p>
              </div>
              <button
                type="button"
                disabled={runningAudit}
                onClick={handleRunAudit}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0284C7] text-white font-bold text-xs hover:bg-[#0369A1] disabled:opacity-50 self-start cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningAudit ? 'animate-spin' : ''}`} />
                {runningAudit ? 'Auditing...' : 'Run Wallet Audit'}
              </button>
            </div>

            {auditReport && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-lg p-3">
                    <p className="text-slate-400">Wallets Scanned</p>
                    <p className="font-mono text-base font-bold text-slate-100">{auditReport.walletsScanned}</p>
                  </div>
                  <div className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-lg p-3">
                    <p className="text-slate-400">Ledger Entries</p>
                    <p className="font-mono text-base font-bold text-slate-100">{auditReport.transactionsScanned}</p>
                  </div>
                  <div className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-lg p-3">
                    <p className="text-slate-400">Balance Mismatches</p>
                    <p className={`font-mono text-base font-bold ${auditReport.balanceMismatches.length ? 'text-[#F87171]' : 'text-[#7DD3FC]'}`}>
                      {auditReport.balanceMismatches.length}
                    </p>
                  </div>
                  <div className="bg-[#070E1F] border border-[#38BDF8]/18 rounded-lg p-3">
                    <p className="text-slate-400">Anomalies Flagged</p>
                    <p className={`font-mono text-base font-bold ${auditReport.anomalies.length ? 'text-amber-300' : 'text-[#7DD3FC]'}`}>
                      {auditReport.anomalies.length}
                    </p>
                  </div>
                </div>

                {auditReport.balanceMismatches.length > 0 && (
                  <div className="bg-[#7F1D1D]/25 border border-[#DC2626]/35 rounded-lg p-3 text-xs space-y-1">
                    <p className="font-bold text-[#FCA5A5]">Balance Mismatches Found:</p>
                    {auditReport.balanceMismatches.map((m) => (
                      <p key={m.userId} className="font-mono text-[#FECACA]">
                        {m.userId}: Actual={formatRupees(m.storedAvailable)} · Expected={formatRupees(m.computedNetFromLedger)} (Δ {m.delta})
                      </p>
                    ))}
                  </div>
                )}

                {auditReport.anomalies.length > 0 && (
                  <div className="bg-amber-950/35 border border-amber-400/40 rounded-lg p-3 text-xs space-y-1">
                    <p className="font-bold text-amber-300">Ledger Anomalies:</p>
                    {auditReport.anomalies.map((a, idx) => (
                      <p key={idx} className="font-mono text-amber-200">
                        [{a.kind}] {a.details}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* Safe Screenshot Preview Modal */}
      {previewProofUrl && isSafeImageUrl(previewProofUrl) && (
        <div
          className="fixed inset-0 z-50 bg-[#03060E]/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            className="bg-[#0B1426] border border-[#38BDF8]/30 rounded-2xl max-w-md w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-lg font-bold text-slate-100">
                Payment Proof Screenshot
              </h4>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="p-1.5 rounded-lg bg-[#0B1730] text-slate-400 hover:text-slate-100 cursor-pointer"
                aria-label="Close proof preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewProofUrl}
              alt="Player PhonePe payment proof"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-[#070E1F]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
