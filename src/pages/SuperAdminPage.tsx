import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Eye,
  EyeOff,
  IndianRupee,
  Landmark,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getPlatformSettings,
  listAdminAuditLogs,
  listAdminRoles,
  listAllPlayersForAdmin,
  superAdminAssignRole,
  updatePlatformSettings,
  writeAdminAuditLog,
} from '../services/adminService';
import {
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
  listAllWalletTransactions,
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
  uploadPhonePeQrFile,
} from '../services/walletService';
import {
  AdminAuditLog,
  AdminRoleDoc,
  UserProfile,
  UserRole,
  WalletTopupRequest,
  WalletTransaction,
  WalletTransactionType,
  WalletWithdrawalRequest,
} from '../types';
import { formatDateTime, formatRupees, getErrorMessage } from '../utils/format';
import {
  WalletReconciliationReport,
  buildTransactionsCsv,
  filterWalletTransactions,
} from '../utils/walletAudit';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

const OWNER_LEDGER_PAGE_SIZE = 15;

export const SuperAdminPage: React.FC = () => {
  const { isSuperAdmin, profile, privateAccount, refreshSession } = useAuth();
  const { showToast, confirm } = useToast();

  const [admins, setAdmins] = useState<AdminRoleDoc[]>([]);
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [topupRequests, setTopupRequests] = useState<WalletTopupRequest[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WalletWithdrawalRequest[]>([]);
  const [allTransactions, setAllTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  // PhonePe Scanner Settings (Owner / Super Admin Exclusive)
  const [qrImageUrl, setQrImageUrl] = useState(DEFAULT_PHONEPE_QR_URL);
  const [upiId, setUpiId] = useState('');
  const [merchantName, setMerchantName] = useState(DEFAULT_PHONEPE_MERCHANT);
  const [bankAccountHint, setBankAccountHint] = useState(DEFAULT_BANK_ACCOUNT_HINT);
  const [paymentNote, setPaymentNote] = useState(DEFAULT_PHONEPE_NOTE);
  const [scannerEnabled, setScannerEnabled] = useState(true);
  const [uploadingQr, setUploadingQr] = useState(false);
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

  // Owner Unified Ledger, Reconciliation & Audit Search
  const [txSearch, setTxSearch] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | WalletTransactionType>('all');
  const [txPage, setTxPage] = useState(1);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditReport, setAuditReport] = useState<WalletReconciliationReport | null>(null);
  const [runningAudit, setRunningAudit] = useState(false);

  // Role Management
  const [selectedUid, setSelectedUid] = useState('');
  const [selectedEmail, setSelectedEmail] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('admin');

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
      const [aList, pList, lList, settings, phonePeCfg, reqList, wdrList, txList] = await Promise.all([
        listAdminRoles(),
        listAllPlayersForAdmin(100),
        listAdminAuditLogs(150),
        getPlatformSettings(),
        getPhonePeConfig(),
        superAdminListTopupRequests(120),
        superAdminListWithdrawalRequests(120),
        listAllWalletTransactions(200),
      ]);
      setAdmins(aList);
      setPlayers(pList);
      setLogs(lList);
      setTopupRequests(reqList);
      setWithdrawalRequests(wdrList);
      setAllTransactions(txList);

      if (pList.length > 0 && !selectedUid) {
        setSelectedUid(pList[0].uid);
      }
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
        setScannerEnabled(Boolean(phonePeCfg.enabled));
      }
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
      setScannerEnabled(Boolean(cfg.enabled));
    });
    const unsubTopups = subscribeAllTopupRequests((items) => {
      setTopupRequests(items);
    }, 120);
    const unsubWithdrawals = subscribeAllWithdrawalRequests((items) => {
      setWithdrawalRequests(items);
    }, 120);

    return () => {
      unsubCfg();
      unsubTopups();
      unsubWithdrawals();
    };
  }, [isSuperAdmin]);

  const filteredOwnerTransactions = useMemo(
    () =>
      filterWalletTransactions(allTransactions, {
        search: txSearch,
        type: txTypeFilter,
      }),
    [allTransactions, txSearch, txTypeFilter]
  );

  const totalTxPages = Math.max(
    1,
    Math.ceil(filteredOwnerTransactions.length / OWNER_LEDGER_PAGE_SIZE)
  );
  const safeTxPage = Math.min(txPage, totalTxPages);
  const paginatedOwnerTransactions = useMemo(() => {
    const start = (safeTxPage - 1) * OWNER_LEDGER_PAGE_SIZE;
    return filteredOwnerTransactions.slice(start, start + OWNER_LEDGER_PAGE_SIZE);
  }, [filteredOwnerTransactions, safeTxPage]);

  useEffect(() => {
    setTxPage(1);
  }, [txSearch, txTypeFilter]);

  if (!isSuperAdmin || !profile) {
    return (
      <EmptyState
        title="Owner / Super Admin Access Only"
        description="Only the verified platform Owner (Super Admin) can manage the PhonePe scanner, approve wallet deposits, or change admin roles."
        action={
          <Link
            to="/"
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
          >
            Return to Home
          </Link>
        }
      />
    );
  }

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const url = await uploadPhonePeQrFile(file);
      setQrImageUrl(url);
      showToast('PhonePe QR image ready. Click Save Scanner to publish.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to process QR image.'), 'error');
    } finally {
      setUploadingQr(false);
      e.target.value = '';
    }
  };

  const handleSavePhonePeScanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingScanner(true);
    try {
      await savePhonePeConfig({
        superAdminUid: profile.uid,
        qrImageUrl,
        upiId,
        merchantName,
        bankAccountHint,
        note: paymentNote,
        enabled: scannerEnabled,
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'update_phonepe_scanner',
        targetType: 'paymentSettings',
        targetId: 'phonepe',
        details: `merchant=${merchantName}, enabled=${scannerEnabled}, upi=${upiId || 'none'}`,
      });
      showToast('PhonePe scanner saved and live in player wallets.', 'success');
      await loadSuperAdmin();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save PhonePe scanner.'), 'error');
    } finally {
      setSavingScanner(false);
    }
  };

  const handleDeletePhonePeScanner = async () => {
    const ok = await confirm({
      title: 'Disable PhonePe Scanner',
      message: 'Disable the PhonePe QR scanner in player wallets?',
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
        action: 'delete_phonepe_scanner',
        targetType: 'paymentSettings',
        targetId: 'phonepe',
        details: 'Disabled PhonePe QR scanner config',
      });
      showToast('PhonePe scanner disabled in player wallets.', 'info');
      await loadSuperAdmin();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to disable scanner.'), 'error');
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

  const handleDownloadCsv = () => {
    const userMap: Record<string, string> = {};
    for (const p of players) userMap[p.uid] = p.username;
    const csv = buildTransactionsCsv(filteredOwnerTransactions, userMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clutchzone-wallet-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUid) return;
    const ok = await confirm({
      title: 'Update Administrator Privileges',
      message: `Assign role "${selectedRole}" to user ${selectedUid}?`,
      confirmLabel: 'Apply Role',
    });
    if (!ok) return;

    try {
      await superAdminAssignRole({
        targetUid: selectedUid,
        targetEmail: selectedEmail || 'assigned-by-super-admin@clutchzone.gg',
        role: selectedRole,
        superAdminUid: profile.uid,
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'assign_role',
        targetType: 'user',
        targetId: selectedUid,
        details: `Assigned role=${selectedRole}`,
      });
      showToast(`Role updated to ${selectedRole}.`, 'success');
      await loadSuperAdmin();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to assign role.'), 'error');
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

  const filteredLogs = logs.filter((l) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.trim().toLowerCase();
    return (
      l.actorEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.targetType.toLowerCase().includes(q) ||
      l.targetId.toLowerCase().includes(q) ||
      l.details.toLowerCase().includes(q)
    );
  });
  const AUDIT_PAGE_SIZE = 20;
  const totalAuditPages = Math.max(1, Math.ceil(filteredLogs.length / AUDIT_PAGE_SIZE));
  const safeAuditPage = Math.min(auditPage, totalAuditPages);
  const paginatedLogs = filteredLogs.slice(
    (safeAuditPage - 1) * AUDIT_PAGE_SIZE,
    safeAuditPage * AUDIT_PAGE_SIZE
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Crown className="w-7 h-7 text-[#A3FF12]" />
          <div>
            <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
              Owner &amp; Super Admin Control
            </h2>
            <p className="text-xs text-[#8E95A5]">
              UPI QR scanner, bank-verified deposit approvals, reversals, reconciliation &amp; audit logs
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadSuperAdmin()}
          className="inline-flex items-center gap-2 self-start px-3.5 py-2 rounded-lg bg-[#13151A] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#1A1D24] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#A3FF12]" />
          Refresh
        </button>
      </div>

      {/* Owner Live Payment Alerts & Verification Mode Status */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#13151A] border border-amber-400/25 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#8E95A5] font-bold">
              Pending Deposits
            </p>
            <p className="font-mono text-2xl font-extrabold text-amber-300 mt-0.5 tabular-nums">
              {pendingTopupsCount}
            </p>
          </div>
          <IndianRupee className="w-6 h-6 text-amber-300/80" />
        </div>
        <div className="bg-[#13151A] border border-white/10 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[#8E95A5] font-bold">
              Pending Withdrawals
            </p>
            <p className="font-mono text-2xl font-extrabold text-[#F5F7FA] mt-0.5 tabular-nums">
              {pendingWithdrawalsCount}
            </p>
          </div>
          <Landmark className="w-6 h-6 text-amber-300/80" />
        </div>
        <div className="bg-[#13151A] border border-[#A3FF12]/20 rounded-xl p-4 space-y-1">
          <p className="text-[11px] uppercase tracking-wider text-[#A3FF12] font-bold">
            Settlement &amp; Gateway Mode
          </p>
          <p className="text-xs text-[#F5F7FA] font-medium">
            Manual UPI + UTR Verification ({bankAccountHint || 'Linked Bank'})
          </p>
          <p className="text-[11px] text-[#8E95A5]">
            Automatic bank/payout APIs and SMS webhooks require external provider credentials not active in this client build.
          </p>
        </div>
      </section>

      {loading ? (
        <SkeletonRows rows={6} />
      ) : (
        <>
          {/* EXCLUSIVE PHONEPE SCANNER & DEPOSIT APPROVALS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* PhonePe Scanner Upload & Config */}
            <form
              onSubmit={handleSavePhonePeScanner}
              className="lg:col-span-5 bg-[#13151A] border border-[#A3FF12]/25 rounded-xl p-5 space-y-4 h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-[#A3FF12]" />
                  My PhonePe Scanner
                </h3>
                <span className="text-[11px] font-semibold text-[#A3FF12]">Owner Only</span>
              </div>
              <p className="text-xs text-[#8E95A5]">
                Upload your PhonePe QR code here. Only your Super Admin account can edit this scanner.
              </p>

              {/* QR Upload + Live Preview */}
              <div className="bg-[#0B0C0E] border border-white/8 rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-36 rounded-xl bg-black border border-white/15 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                  {isSafeImageUrl(qrImageUrl) ? (
                    <img
                      src={qrImageUrl}
                      alt="PhonePe QR Scanner"
                      className="w-full h-auto object-contain rounded-lg"
                    />
                  ) : (
                    <div className="h-32 flex flex-col items-center justify-center text-center text-[#8E95A5] space-y-1">
                      <QrCode className="w-8 h-8 mx-auto" />
                      <p className="text-[10px] font-semibold">No QR Uploaded</p>
                    </div>
                  )}
                </div>
                <div className="flex-1 w-full space-y-2.5">
                  <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] transition-colors cursor-pointer">
                    <Upload className="w-4 h-4" />
                    {uploadingQr ? 'Processing QR...' : 'Upload PhonePe QR'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleQrFileChange}
                      disabled={uploadingQr}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-[#8E95A5]">
                    PNG, JPEG, or WebP from gallery/PC (auto-optimized for fast scan).
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">
                  Or Direct QR Image URL (HTTPS)
                </label>
                <input
                  type="text"
                  value={qrImageUrl.startsWith('data:') ? '' : qrImageUrl}
                  onChange={(e) => setQrImageUrl(e.target.value)}
                  placeholder={qrImageUrl.startsWith('data:') ? 'Uploaded QR image ready' : 'https://...'}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Receiver / Merchant Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={merchantName}
                    onChange={(e) => setMerchantName(e.target.value)}
                    placeholder="CLUTCHZONE"
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">PhonePe UPI ID (Optional)</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@ybl"
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">
                    Linked Bank Account Hint
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={bankAccountHint}
                    onChange={(e) => setBankAccountHint(e.target.value)}
                    placeholder="Indian Bank (...5575)"
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Player Instructions</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="Scan & pay via UPI, then submit your 12-digit Bank UTR."
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#F5F7FA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scannerEnabled}
                  onChange={(e) => setScannerEnabled(e.target.checked)}
                  className="accent-[#A3FF12]"
                />
                Show PhonePe Add-Money option in Player Wallets
              </label>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingScanner || uploadingQr || !isSafeImageUrl(qrImageUrl)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingScanner ? 'Saving...' : 'Save Scanner'}
                </button>
                {qrImageUrl && (
                  <button
                    type="button"
                    onClick={handleDeletePhonePeScanner}
                    aria-label="Remove PhonePe Scanner"
                    className="p-2.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>

            {/* Wallet Deposit Requests Queue */}
            <section className="lg:col-span-7 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                    <IndianRupee className="w-5 h-5 text-[#A3FF12]" />
                    UPI Deposit Requests ({pendingTopupsCount} Pending)
                  </h3>
                  <p className="text-xs text-[#8E95A5]">
                    Verify UTR in {bankAccountHint || 'your bank statement'} before approving.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0C0E] border border-white/10 rounded-lg self-start">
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
                          ? 'bg-[#A3FF12] text-[#0B0C0E]'
                          : 'text-[#8E95A5] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Important FamPay / Cross-App Bank Statement Warning */}
              <div className="bg-amber-500/10 border border-amber-400/25 rounded-lg p-3 flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p>
                  Payments made via <strong>FamPay, GPay, or Paytm</strong> settle via NPCI directly into{' '}
                  <strong>{bankAccountHint || 'your bank account'}</strong> and may not show in PhonePe&apos;s app feed. Always check your bank statement before rejecting or reversing.
                </p>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#8E95A5] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={topupSearch}
                  onChange={(e) => setTopupSearch(e.target.value)}
                  placeholder="Search deposits by @username, UTR, or note..."
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-[#F5F7FA]"
                />
              </div>

              {visibleTopups.length === 0 ? (
                <div className="bg-[#0B0C0E] border border-white/8 rounded-xl p-8 text-center">
                  <p className="text-sm font-semibold text-[#F5F7FA]">
                    No Matching Deposit Requests
                  </p>
                  <p className="text-xs text-[#8E95A5] mt-1">
                    Player UPI payments matching the selected status or search will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {visibleTopups.map((req) => (
                    <div
                      key={req.id}
                      className="bg-[#0B0C0E] border border-white/8 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-mono text-lg font-bold text-[#A3FF12]">
                              {formatRupees(req.amount)}
                            </span>
                            <span className="text-sm font-semibold text-[#F5F7FA]">
                              @{req.username}
                            </span>
                            <StatusLabel status={req.status} />
                            {req.paymentMethod && (
                              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#13151A] border border-white/10 text-[#8E95A5]">
                                {req.paymentMethod}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-[#8E95A5] mt-1">
                            UTR: <strong className="text-[#F5F7FA]">{req.utrNumber}</strong> ·{' '}
                            {formatDateTime(req.createdAt)}
                          </p>
                          {req.note && (
                            <p className="text-xs text-[#8E95A5] mt-0.5">Note: {req.note}</p>
                          )}
                          {req.rejectionReason && (
                            <p className="text-xs text-rose-400 mt-0.5">
                              Reason: {req.rejectionReason}
                            </p>
                          )}
                          {Array.isArray(req.statusHistory) && req.statusHistory.length > 0 && (
                            <details className="mt-1.5 text-[11px] text-[#8E95A5]">
                              <summary className="cursor-pointer hover:text-[#F5F7FA]">
                                Status Timeline ({req.statusHistory.length})
                              </summary>
                              <ul className="mt-1 pl-3 border-l border-white/10 space-y-0.5 font-mono">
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
                            className="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-lg bg-[#13151A] border border-white/10 text-xs font-semibold text-[#A3FF12] hover:bg-[#1A1D24] cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View Proof
                          </button>
                        )}
                      </div>

                      {isPendingTopupStatus(req.status) && (
                        <div className="pt-2 border-t border-white/8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={rejectReasonMap[req.id] || ''}
                            onChange={(e) =>
                              setRejectReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Rejection reason (if rejecting)"
                            className="flex-1 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewTopup(req, 'approved')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve {formatRupees(req.amount)}
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewTopup(req, 'rejected')}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/20 text-rose-300 font-semibold text-xs hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {isCreditedTopupStatus(req.status) && (
                        <div className="pt-2 border-t border-white/8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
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
                            className="flex-1 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReverseTopup(req)}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500/20 border border-rose-500/35 text-rose-300 font-bold text-xs hover:bg-rose-500/30 disabled:opacity-50 shrink-0 cursor-pointer"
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

          {/* UPI Withdrawal Requests Queue */}
          <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-amber-300" />
                  Player UPI Withdrawal Requests ({pendingWithdrawalsCount} Active)
                </h3>
                <p className="text-xs text-[#8E95A5]">
                  Reserved funds are held atomically. Enter the verified payout UTR before marking Paid; failed, rejected, or reversed payouts return funds automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0B0C0E] border border-white/10 rounded-lg self-start">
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
                        ? 'bg-[#A3FF12] text-[#0B0C0E]'
                        : 'text-[#8E95A5] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8E95A5] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={withdrawalSearch}
                onChange={(e) => setWithdrawalSearch(e.target.value)}
                placeholder="Search withdrawals by @username, UPI ID, payout UTR, or request ID..."
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-[#F5F7FA]"
              />
            </div>

            {visibleWithdrawals.length === 0 ? (
              <p className="text-xs text-[#8E95A5]">No withdrawal requests match the selected filter.</p>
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
                      className="bg-[#0B0C0E] border border-white/8 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-mono text-lg font-bold text-amber-300">
                              {formatRupees(req.amount)}
                            </span>
                            <span className="text-sm font-semibold text-[#F5F7FA]">
                              @{req.username}
                            </span>
                            <StatusLabel status={paid ? 'paid' : req.status} />
                            {req.fundsReserved && (
                              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#13151A] border border-white/10 text-[#A3FF12]">
                                Held in Reserve
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#8E95A5] mt-1">
                            <span>
                              UPI: <strong className="text-[#F5F7FA]">{displayedUpi}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedUpiIds((prev) => ({ ...prev, [req.id]: !isRevealed }))
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#13151A] border border-white/10 text-[10px] text-[#A3FF12] cursor-pointer"
                            >
                              {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              {isRevealed ? 'Hide' : 'Reveal'}
                            </button>
                            {req.accountName && <span>· {req.accountName}</span>}
                            <span>· {formatDateTime(req.createdAt)}</span>
                          </div>
                          {req.payoutUtr && (
                            <p className="text-xs font-mono text-[#A3FF12] mt-0.5">
                              Payout UTR: {req.payoutUtr}
                            </p>
                          )}
                          {req.ledgerTransactionId && (
                            <p className="text-[11px] font-mono text-[#8E95A5] mt-0.5">
                              Ledger Ref: {req.ledgerTransactionId}
                            </p>
                          )}
                          {req.rejectionReason && (
                            <p className="text-xs text-rose-400 mt-0.5">
                              Reason: {req.rejectionReason}
                            </p>
                          )}
                          {Array.isArray(req.statusHistory) && req.statusHistory.length > 0 && (
                            <details className="mt-1.5 text-[11px] text-[#8E95A5]">
                              <summary className="cursor-pointer hover:text-[#F5F7FA]">
                                Withdrawal Status Timeline ({req.statusHistory.length})
                              </summary>
                              <ul className="mt-1 pl-3 border-l border-white/10 space-y-0.5 font-mono">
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
                        <div className="pt-2 border-t border-white/8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={payoutUtrMap[req.id] || ''}
                            onChange={(e) =>
                              setPayoutUtrMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Verified Payout UTR (min 6 chars)"
                            className="sm:w-52 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={rejectReasonMap[req.id] || ''}
                            onChange={(e) =>
                              setRejectReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Failure / rejection reason"
                            className="flex-1 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {!isProcessing && (
                              <button
                                type="button"
                                disabled={reviewingId === req.id}
                                onClick={() => handleReviewWithdrawal(req, 'processing')}
                                className="px-3 py-2 rounded-lg bg-amber-500/20 text-amber-300 font-semibold text-xs hover:bg-amber-500/30 disabled:opacity-50 cursor-pointer"
                              >
                                Processing
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewWithdrawal(req, 'paid')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mark Paid
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewWithdrawal(req, 'failed')}
                              className="px-3 py-2 rounded-lg bg-rose-500/15 text-rose-300 font-semibold text-xs hover:bg-rose-500/25 disabled:opacity-50 cursor-pointer"
                            >
                              Fail
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === req.id}
                              onClick={() => handleReviewWithdrawal(req, 'rejected')}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/20 text-rose-300 font-semibold text-xs hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        </div>
                      )}

                      {paid && (
                        <div className="pt-2 border-t border-white/8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={reversalReasonMap[req.id] || ''}
                            onChange={(e) =>
                              setReversalReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Reason to reverse payout & credit wallet back (min 5 chars)"
                            className="flex-1 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReviewWithdrawal(req, 'reversed')}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500/20 border border-rose-500/35 text-rose-300 font-bold text-xs hover:bg-rose-500/30 disabled:opacity-50 shrink-0 cursor-pointer"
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Assign / Revoke Admin Role */}
            <form
              onSubmit={handleAssignRole}
              className="lg:col-span-6 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4"
            >
              <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#A3FF12]" />
                Assign / Revoke Admin Roles
              </h3>
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">Select User</label>
                <select
                  value={selectedUid}
                  onChange={(e) => setSelectedUid(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                >
                  {players.map((p) => (
                    <option key={p.uid} value={p.uid}>
                      @{p.username} · {p.fullName} (current: {p.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">
                    Reference Email (Audit)
                  </label>
                  <input
                    type="email"
                    value={selectedEmail}
                    onChange={(e) => setSelectedEmail(e.target.value)}
                    placeholder="admin@clutchzone.gg"
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Target Role</label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="player">Player (Revoke Admin)</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm cursor-pointer"
              >
                Update Role Authorization
              </button>

              <div className="pt-4 border-t border-white/8 space-y-2">
                <p className="text-xs font-semibold text-[#8E95A5]">
                  Authorized Administrators ({admins.length})
                </p>
                <div className="divide-y divide-white/6">
                  {admins.map((a) => (
                    <div
                      key={a.uid}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-mono text-[#F5F7FA]">{a.email || a.uid}</span>
                      <span className="text-[#A3FF12] font-semibold uppercase">{a.role}</span>
                    </div>
                  ))}
                </div>
              </div>
            </form>

            {/* Platform Settings */}
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-6 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4"
            >
              <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                Global Platform Settings
              </h3>
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">Platform Title</label>
                <input
                  type="text"
                  required
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">
                  Supported Esports Titles (comma-separated)
                </label>
                <input
                  type="text"
                  required
                  value={supportedGamesText}
                  onChange={(e) => setSupportedGamesText(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Default Kill Pts</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={defaultKillPoints}
                    onChange={(e) => setDefaultKillPoints(Number(e.target.value))}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Default Bonus Pts</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={defaultBonusPoints}
                    onChange={(e) => setDefaultBonusPoints(Number(e.target.value))}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#F5F7FA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowRegistrations}
                    onChange={(e) => setAllowRegistrations(e.target.checked)}
                    className="accent-[#A3FF12]"
                  />
                  Allow new tournament registrations globally
                </label>
                <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintenanceMode}
                    onChange={(e) => setMaintenanceMode(e.target.checked)}
                    className="accent-amber-400"
                  />
                  Maintenance Mode Flag
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Global Settings
              </button>
            </form>
          </div>

          {/* Wallet Reconciliation Audit (Read-Only Non-Destructive) */}
          <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#A3FF12]" />
                  Wallet Reconciliation &amp; Integrity Audit
                </h3>
                <p className="text-xs text-[#8E95A5]">
                  Read-only scan comparing wallet balances, immutable ledger totals, duplicate UTRs, and approved deposits/withdrawals. Never mutates balances.
                </p>
              </div>
              <button
                type="button"
                disabled={runningAudit}
                onClick={handleRunAudit}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] disabled:opacity-50 self-start cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${runningAudit ? 'animate-spin' : ''}`} />
                {runningAudit ? 'Auditing...' : 'Run Wallet Audit'}
              </button>
            </div>

            {auditReport && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-3">
                    <p className="text-[#8E95A5]">Wallets Scanned</p>
                    <p className="font-mono text-base font-bold text-[#F5F7FA]">{auditReport.walletsScanned}</p>
                  </div>
                  <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-3">
                    <p className="text-[#8E95A5]">Ledger Entries</p>
                    <p className="font-mono text-base font-bold text-[#F5F7FA]">{auditReport.transactionsScanned}</p>
                  </div>
                  <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-3">
                    <p className="text-[#8E95A5]">Balance Mismatches</p>
                    <p className={`font-mono text-base font-bold ${auditReport.balanceMismatches.length ? 'text-rose-400' : 'text-[#A3FF12]'}`}>
                      {auditReport.balanceMismatches.length}
                    </p>
                  </div>
                  <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-3">
                    <p className="text-[#8E95A5]">Anomalies Flagged</p>
                    <p className={`font-mono text-base font-bold ${auditReport.anomalies.length ? 'text-amber-300' : 'text-[#A3FF12]'}`}>
                      {auditReport.anomalies.length}
                    </p>
                  </div>
                </div>

                {auditReport.balanceMismatches.length > 0 && (
                  <div className="bg-rose-500/10 border border-rose-500/30 rounded-lg p-3 text-xs space-y-1">
                    <p className="font-bold text-rose-300">Balance Mismatches Found:</p>
                    {auditReport.balanceMismatches.map((m) => (
                      <p key={m.userId} className="font-mono text-rose-200">
                        {m.userId}: Actual={formatRupees(m.storedAvailable)} · Expected={formatRupees(m.computedNetFromLedger)} (Δ {m.delta})
                      </p>
                    ))}
                  </div>
                )}

                {auditReport.anomalies.length > 0 && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-xs space-y-1">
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

          {/* Unified Paginated Wallet Transaction History + CSV Export */}
          <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                  All Wallet Transactions ({filteredOwnerTransactions.length})
                </h3>
                <p className="text-xs text-[#8E95A5]">
                  Searchable, paginated audit trail across deposits, rewards, entry fees, refunds, reversals, and payouts.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={filteredOwnerTransactions.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B0C0E] border border-white/15 text-xs font-bold text-[#A3FF12] hover:border-[#A3FF12]/50 disabled:opacity-40 self-start cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#8E95A5] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="Search by userId, UTR, tournamentId, or description..."
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-[#F5F7FA]"
                />
              </div>
              <select
                value={txTypeFilter}
                onChange={(e) =>
                  setTxTypeFilter(e.target.value as 'all' | WalletTransactionType)
                }
                className="bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F7FA]"
              >
                <option value="all">All Types ({allTransactions.length})</option>
                <option value="deposit">Deposits</option>
                <option value="reward">Winnings / Rewards</option>
                <option value="tournament_entry">Match Entries</option>
                <option value="refund">Refunds</option>
                <option value="reversal">Reversals</option>
                <option value="withdrawal">Withdrawals</option>
                <option value="admin_adjustment">Adjustments</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#8E95A5] border-b border-white/8">
                  <tr>
                    <th className="py-2.5 pr-4">Date (IST)</th>
                    <th className="py-2.5 pr-4">Player</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Reference / Reason</th>
                    <th className="py-2.5 pr-4 text-right">Amount</th>
                    <th className="py-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {paginatedOwnerTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[#8E95A5]">
                        No wallet transactions match the filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedOwnerTransactions.map((tx) => {
                      const pl = players.find((p) => p.uid === tx.userId);
                      return (
                        <tr key={tx.id}>
                          <td className="py-2.5 pr-4 font-mono text-[#8E95A5] whitespace-nowrap">
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td className="py-2.5 pr-4 text-[#F5F7FA] whitespace-nowrap">
                            {pl ? `@${pl.username}` : tx.userId}
                          </td>
                          <td className="py-2.5 pr-4 capitalize whitespace-nowrap">
                            {tx.type.replace(/_/g, ' ')}
                          </td>
                          <td className="py-2.5 pr-4 text-[#8E95A5]">
                            {tx.description}
                            {(tx.paymentReference || tx.referenceId) && (
                              <span className="block font-mono text-[10px] text-[#8E95A5]/80">
                                Ref: {tx.paymentReference || tx.referenceId}
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-2.5 pr-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                              tx.amount >= 0 ? 'text-[#A3FF12]' : 'text-rose-400'
                            }`}
                          >
                            {tx.amount >= 0 ? `+${formatRupees(tx.amount)}` : formatRupees(tx.amount)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {formatRupees(tx.balanceAfter)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalTxPages > 1 && (
              <div className="flex items-center justify-between pt-1 text-xs text-[#8E95A5]">
                <span className="font-mono">
                  Page {safeTxPage} / {totalTxPages} ({filteredOwnerTransactions.length} entries)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeTxPage <= 1}
                    onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safeTxPage >= totalTxPages}
                    onClick={() => setTxPage((p) => Math.min(totalTxPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Immutable Admin Audit Logs */}
          <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
                Immutable Administrator Audit Logs ({filteredLogs.length})
              </h3>
              <div className="relative sm:w-80">
                <Search className="w-3.5 h-3.5 text-[#8E95A5] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={auditSearch}
                  onChange={(e) => {
                    setAuditSearch(e.target.value);
                    setAuditPage(1);
                  }}
                  placeholder="Filter by actor, action, target, or details..."
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg pl-8 pr-3 py-2 text-xs text-[#F5F7FA]"
                />
              </div>
            </div>
            <div className="bg-[#0B0C0E] border border-white/8 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#8E95A5] border-b border-white/8">
                  <tr>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {paginatedLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-[#8E95A5]">
                        No matching administrative audit logs found.
                      </td>
                    </tr>
                  ) : (
                    paginatedLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-mono text-[#8E95A5] whitespace-nowrap">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-[#F5F7FA]">
                          {log.actorEmail}{' '}
                          <span className="text-[#A3FF12] uppercase text-[10px]">
                            ({log.actorRole})
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#F5F7FA]">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-[#8E95A5]">
                          {log.targetType}:{log.targetId}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#8E95A5] whitespace-nowrap">
                          {log.previousState || log.newState
                            ? `${log.previousState || '—'} → ${log.newState || '—'}`
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-[#8E95A5]">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalAuditPages > 1 && (
              <div className="flex items-center justify-between pt-1 text-xs text-[#8E95A5]">
                <span className="font-mono">
                  Page {safeAuditPage} / {totalAuditPages} ({filteredLogs.length} entries)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safeAuditPage <= 1}
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={safeAuditPage >= totalAuditPages}
                    onClick={() => setAuditPage((p) => Math.min(totalAuditPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B0C0E] border border-white/10 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {/* Safe Screenshot Preview Modal */}
      {previewProofUrl && isSafeImageUrl(previewProofUrl) && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            className="bg-[#13151A] border border-white/15 rounded-2xl max-w-md w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-lg font-bold text-[#F5F7FA]">
                Payment Proof Screenshot
              </h4>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="p-1.5 rounded-lg bg-[#1A1D24] text-[#8E95A5] hover:text-white cursor-pointer"
                aria-label="Close proof preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewProofUrl}
              alt="Player PhonePe payment proof"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-[#0B0C0E]"
            />
          </div>
        </div>
      )}
    </div>
  );
};
