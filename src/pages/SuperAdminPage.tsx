import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Crown,
  Eye,
  IndianRupee,
  Landmark,
  QrCode,
  RefreshCw,
  Save,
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
  DEFAULT_PHONEPE_MERCHANT,
  DEFAULT_PHONEPE_NOTE,
  DEFAULT_PHONEPE_QR_URL,
  deletePhonePeConfig,
  getPhonePeConfig,
  isSafeImageUrl,
  savePhonePeConfig,
  subscribeAllTopupRequests,
  subscribeAllWithdrawalRequests,
  subscribePhonePeConfig,
  superAdminListTopupRequests,
  superAdminListWithdrawalRequests,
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
  WalletWithdrawalRequest,
} from '../types';
import { formatDateTime, formatRupees, getErrorMessage } from '../utils/format';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

export const SuperAdminPage: React.FC = () => {
  const { isSuperAdmin, profile, privateAccount, refreshSession } = useAuth();
  const { showToast, confirm } = useToast();

  const [admins, setAdmins] = useState<AdminRoleDoc[]>([]);
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [topupRequests, setTopupRequests] = useState<WalletTopupRequest[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WalletWithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);

  // PhonePe Scanner Settings (Owner / Super Admin Exclusive)
  const [qrImageUrl, setQrImageUrl] = useState(DEFAULT_PHONEPE_QR_URL);
  const [upiId, setUpiId] = useState('');
  const [merchantName, setMerchantName] = useState(DEFAULT_PHONEPE_MERCHANT);
  const [paymentNote, setPaymentNote] = useState(DEFAULT_PHONEPE_NOTE);
  const [scannerEnabled, setScannerEnabled] = useState(true);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingScanner, setSavingScanner] = useState(false);

  // Top-up & Withdrawal Request Review
  const [requestFilter, setRequestFilter] = useState<'pending' | 'all'>('pending');
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});
  const [payoutUtrMap, setPayoutUtrMap] = useState<Record<string, string>>({});
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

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
      const [aList, pList, lList, settings, phonePeCfg, reqList, wdrList] = await Promise.all([
        listAdminRoles(),
        listAllPlayersForAdmin(80),
        listAdminAuditLogs(60),
        getPlatformSettings(),
        getPhonePeConfig(),
        superAdminListTopupRequests(80),
        superAdminListWithdrawalRequests(80),
      ]);
      setAdmins(aList);
      setPlayers(pList);
      setLogs(lList);
      setTopupRequests(reqList);
      setWithdrawalRequests(wdrList);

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
      setPaymentNote(cfg.note || DEFAULT_PHONEPE_NOTE);
      setScannerEnabled(Boolean(cfg.enabled));
    });
    const unsubTopups = subscribeAllTopupRequests((items) => {
      setTopupRequests(items);
    }, 80);
    const unsubWithdrawals = subscribeAllWithdrawalRequests((items) => {
      setWithdrawalRequests(items);
    }, 80);

    return () => {
      unsubCfg();
      unsubTopups();
      unsubWithdrawals();
    };
  }, [isSuperAdmin]);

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
        title: 'Confirm PhonePe Payment Received',
        message: `Verify you received ${formatRupees(req.amount)} on PhonePe (UTR: ${req.utrNumber}) and credit @${req.username}'s wallet?`,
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

  const handleReviewWithdrawal = async (
    req: WalletWithdrawalRequest,
    decision: 'approved' | 'rejected'
  ) => {
    if (decision === 'approved') {
      const ok = await confirm({
        title: 'Confirm UPI Withdrawal Payout',
        message: `Confirm you paid ${formatRupees(req.amount)} to ${req.upiId} (@${req.username}) and deduct from their wallet?`,
        confirmLabel: `Mark Paid & Deduct ${formatRupees(req.amount)}`,
      });
      if (!ok) return;
    }

    setReviewingId(req.id);
    try {
      const newBalance = await superAdminReviewWithdrawalRequest({
        request: req,
        decision,
        superAdminUid: profile.uid,
        payoutUtr: payoutUtrMap[req.id] || '',
        rejectionReason: rejectReasonMap[req.id] || '',
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: decision === 'approved' ? 'approve_withdrawal' : 'reject_withdrawal',
        targetType: 'walletWithdrawalRequest',
        targetId: req.id,
        details: `${decision.toUpperCase()} ₹${req.amount} to ${req.upiId} (@${req.username})${
          newBalance !== null ? ` -> Balance ₹${newBalance}` : ''
        }`,
      });
      showToast(
        decision === 'approved'
          ? `Withdrawal marked paid! Deducted ${formatRupees(req.amount)}.`
          : `Declined withdrawal request from @${req.username}.`,
        decision === 'approved' ? 'success' : 'info'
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

  const pendingTopupsCount = topupRequests.filter((r) => r.status === 'pending').length;
  const visibleTopups =
    requestFilter === 'pending'
      ? topupRequests.filter((r) => r.status === 'pending')
      : topupRequests;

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
              Exclusive PhonePe QR scanner, wallet deposit approvals, roles &amp; audit logs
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

              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">Player Instructions</label>
                <input
                  type="text"
                  maxLength={300}
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="Scan & pay via PhonePe, then submit your UTR."
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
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

            {/* PhonePe Wallet Deposit Requests Queue */}
            <section className="lg:col-span-7 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                    <IndianRupee className="w-5 h-5 text-[#A3FF12]" />
                    PhonePe Deposit Requests ({pendingTopupsCount} Pending)
                  </h3>
                  <p className="text-xs text-[#8E95A5]">
                    Verify UTR in your PhonePe app before clicking Approve to credit ₹.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#0B0C0E] border border-white/10 rounded-lg self-start">
                  <button
                    type="button"
                    onClick={() => setRequestFilter('pending')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      requestFilter === 'pending'
                        ? 'bg-[#A3FF12] text-[#0B0C0E]'
                        : 'text-[#8E95A5] hover:text-white'
                    }`}
                  >
                    Pending ({pendingTopupsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestFilter('all')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      requestFilter === 'all'
                        ? 'bg-[#A3FF12] text-[#0B0C0E]'
                        : 'text-[#8E95A5] hover:text-white'
                    }`}
                  >
                    All ({topupRequests.length})
                  </button>
                </div>
              </div>

              {visibleTopups.length === 0 ? (
                <div className="bg-[#0B0C0E] border border-white/8 rounded-xl p-8 text-center">
                  <p className="text-sm font-semibold text-[#F5F7FA]">
                    {requestFilter === 'pending' ? 'No Pending Deposits' : 'No Deposit Requests Yet'}
                  </p>
                  <p className="text-xs text-[#8E95A5] mt-1">
                    Player PhonePe payments submitted for wallet credit will appear here.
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

                      {req.status === 'pending' && (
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
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* UPI Withdrawal Requests Queue */}
          <section className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-amber-300" />
                  Player UPI Withdrawal Requests (
                  {withdrawalRequests.filter((r) => r.status === 'pending').length} Pending)
                </h3>
                <p className="text-xs text-[#8E95A5]">
                  Pay the player&apos;s UPI ID via PhonePe, then click Mark Paid to deduct atomically.
                </p>
              </div>
            </div>

            {withdrawalRequests.length === 0 ? (
              <p className="text-xs text-[#8E95A5]">No withdrawal requests yet.</p>
            ) : (
              <div className="space-y-3">
                {withdrawalRequests.map((req) => (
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
                          <StatusLabel status={req.status} />
                        </div>
                        <p className="text-xs font-mono text-[#8E95A5] mt-1">
                          UPI: <strong className="text-[#F5F7FA]">{req.upiId}</strong>
                          {req.accountName ? ` · ${req.accountName}` : ''} ·{' '}
                          {formatDateTime(req.createdAt)}
                        </p>
                        {req.payoutUtr && (
                          <p className="text-xs font-mono text-[#A3FF12] mt-0.5">
                            Payout UTR: {req.payoutUtr}
                          </p>
                        )}
                        {req.rejectionReason && (
                          <p className="text-xs text-rose-400 mt-0.5">
                            Reason: {req.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>

                    {req.status === 'pending' && (
                      <div className="pt-2 border-t border-white/8 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          value={payoutUtrMap[req.id] || ''}
                          onChange={(e) =>
                            setPayoutUtrMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="Payout UTR (optional)"
                          className="sm:w-44 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs font-mono"
                        />
                        <input
                          type="text"
                          value={rejectReasonMap[req.id] || ''}
                          onChange={(e) =>
                            setRejectReasonMap((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          placeholder="Rejection reason (if declining)"
                          className="flex-1 bg-[#13151A] border border-white/10 rounded-lg px-3 py-2 text-xs"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={reviewingId === req.id}
                            onClick={() => handleReviewWithdrawal(req, 'approved')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Paid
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
                  </div>
                ))}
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

          {/* Immutable Admin Audit Logs */}
          <section className="space-y-3">
            <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
              Immutable Administrator Audit Logs
            </h3>
            <div className="bg-[#13151A] border border-white/8 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#8E95A5] border-b border-white/8">
                  <tr>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-[#8E95A5]">
                        No administrative actions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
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
                        <td className="py-3 px-4 text-[#8E95A5]">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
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
