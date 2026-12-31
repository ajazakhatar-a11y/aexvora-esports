import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  GatewayCapabilities,
  buildUpiIntentLinks,
  calculateRechargeSummary,
  checkServerPaymentStatus,
  createServerPaymentOrder,
  fetchGatewayCapabilities,
  generateOrderReference,
  isValidUpiId,
} from '../../services/paymentGatewayService';
import { PaymentMethod, PaymentSettings, WalletTopupRequest } from '../../types';
import { formatRupees } from '../../utils/format';

type ModalStep = 'amount' | 'pay' | 'status';
type PaymentOutcome = 'pending' | 'success' | 'failed' | 'cancelled';

const PRESET_AMOUNTS = [50, 100, 200, 300, 500, 1000];

interface AddMoneyModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  username: string;
  userEmail?: string;
  availableBalance: number;
  isVerified: boolean;
  config: PaymentSettings;
  topupRequests: WalletTopupRequest[];
  onRefreshWallet: () => Promise<void>;
  onTopupSubmitted: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const AddMoneyModal: React.FC<AddMoneyModalProps> = ({
  open,
  onClose,
  userId,
  username,
  userEmail,
  availableBalance,
  isVerified,
  config,
  onRefreshWallet,
  showToast,
}) => {
  const [step, setStep] = useState<ModalStep>('amount');
  const [selectedAmount, setSelectedAmount] = useState<number>(100);
  const [orderRef, setOrderRef] = useState<string>(() => generateOrderReference('CZ'));
  const [gatewayOrderId, setGatewayOrderId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi_intent');
  const [capabilities, setCapabilities] = useState<GatewayCapabilities | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);

  const [outcome, setOutcome] = useState<PaymentOutcome>('pending');
  const [statusMessage, setStatusMessage] = useState('');
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [gatewayVerifiedPaymentId, setGatewayVerifiedPaymentId] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const launchedUpiRef = useRef(false);

  const minAmount = Math.max(1, config.minAmount ?? 10);
  const maxAmount = Math.max(minAmount, config.maxAmount ?? 50000);

  const summary = useMemo(
    () =>
      calculateRechargeSummary({
        amount: selectedAmount,
        minAmount,
        maxAmount,
        feeFlat: config.feeFlat ?? 0,
        feePercent: config.feePercent ?? 0,
      }),
    [selectedAmount, minAmount, maxAmount, config.feeFlat, config.feePercent]
  );

  const upiLinks = useMemo(() => {
    if (!config.upiId || !isValidUpiId(config.upiId)) return null;
    return buildUpiIntentLinks({
      upiId: config.upiId,
      merchantName: config.merchantName || 'CLUTCHZONE',
      amount: summary.totalPayable > 0 ? summary.totalPayable : Math.max(minAmount, selectedAmount),
      note: `CLUTCHZONE @${username} ${orderRef}`,
      transactionRef: orderRef,
    });
  }, [config.upiId, config.merchantName, summary.totalPayable, minAmount, selectedAmount, username, orderRef]);

  const upiIntentAvailable =
    config.upiIntentEnabled !== false && Boolean(upiLinks);
  const addMoneyEnabled =
    Boolean(config.enabled) && (upiIntentAvailable || Boolean(capabilities?.gatewayConfigured));

  // Load non-secret server gateway capabilities when modal opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetchGatewayCapabilities().then((caps) => {
      if (active) setCapabilities(caps);
    });
    return () => {
      active = false;
    };
  }, [open]);

  // Reset transient state cleanly when modal opens & clamp default amount within configured limits
  useEffect(() => {
    if (!open) return;
    setStep('amount');
    setOrderRef(generateOrderReference('CZ'));
    setGatewayOrderId('');
    setGatewayVerifiedPaymentId('');
    setOutcome('pending');
    setStatusMessage('');
    setCopiedUpi(false);
    setSelectedAmount((prev) => {
      if (prev >= minAmount && prev <= maxAmount) return prev;
      return Math.min(maxAmount, Math.max(minAmount, 100));
    });
    launchedUpiRef.current = false;
  }, [open, minAmount, maxAmount]);

  // Close with Escape key on desktop
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Returning from external UPI app advances strictly to PENDING status (never fake success)
  useEffect(() => {
    if (!open) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && launchedUpiRef.current && step === 'pay') {
        launchedUpiRef.current = false;
        setOutcome('pending');
        setStatusMessage(
          'Returned from your UPI app. Wallet balance updates only after server-side payment verification — tap Check Payment Status below.'
        );
        setStep('status');
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [open, step]);

  if (!open) return null;

  const preferredMode = config.verificationMode || 'manual_upi';
  const gatewayReady = Boolean(
    capabilities?.gatewayConfigured &&
      (preferredMode === 'manual_upi' ? true : capabilities.activeProvider === preferredMode)
  );

  const handleCopyUpi = async () => {
    if (!config.upiId) return;
    try {
      await navigator.clipboard.writeText(config.upiId);
      setCopiedUpi(true);
      showToast('UPI ID copied.', 'success');
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      showToast('Could not copy UPI ID.', 'error');
    }
  };

  const handleProceedToPay = async () => {
    if (!isVerified) {
      showToast('Please verify your email address before adding money.', 'error');
      return;
    }
    if (!summary.valid) {
      showToast(summary.error || 'Enter a valid recharge amount.', 'error');
      return;
    }

    const freshRef = generateOrderReference('CZ');
    setOrderRef(freshRef);
    setGatewayOrderId('');
    setGatewayVerifiedPaymentId('');
    launchedUpiRef.current = false;

    if (gatewayReady) {
      setCreatingOrder(true);
      const orderRes = await createServerPaymentOrder({
        amountInr: summary.totalPayable,
        baseAmountInr: summary.baseAmount,
        feeAmountInr: summary.feeAmount,
        orderRef: freshRef,
        customerId: userId,
        customerName: username,
        customerEmail: userEmail,
        preferredProvider:
          preferredMode === 'razorpay' || preferredMode === 'cashfree'
            ? preferredMode
            : undefined,
      });
      setCreatingOrder(false);

      if (!orderRes.ok || !orderRes.orderId) {
        setOutcome('failed');
        setStatusMessage(
          orderRes.error || 'Could not initiate payment order with the payment gateway.'
        );
        setStep('status');
        return;
      }

      setGatewayOrderId(orderRes.orderId);
      setOrderRef(orderRes.orderId);
      if (orderRes.provider === 'razorpay' || orderRes.provider === 'cashfree') {
        setPaymentMethod(orderRes.provider);
      }
    }

    setStep('pay');
  };

  const handleLaunchUpiApp = (method: PaymentMethod) => {
    setPaymentMethod(method);
    launchedUpiRef.current = true;
  };

  const handleProceedToStatus = () => {
    setOutcome('pending');
    setStatusMessage(
      gatewayOrderId
        ? 'Tap "Check Payment Status" below to verify directly with the payment gateway.'
        : 'Waiting for payment confirmation. Your wallet updates automatically once payment is verified by the server.'
    );
    setStep('status');
  };

  const handleCancelPayment = () => {
    launchedUpiRef.current = false;
    setOutcome('cancelled');
    setStatusMessage('Payment cancelled. No amount has been added to your wallet.');
    setStep('status');
  };

  const handleCheckStatus = async () => {
    setCheckingStatus(true);
    try {
      if (gatewayOrderId) {
        const res = await checkServerPaymentStatus(gatewayOrderId);
        if (res.status === 'verified') {
          setGatewayVerifiedPaymentId(res.paymentId || '');
          setOutcome('success');
          setStatusMessage(
            capabilities?.serverAutoCreditEnabled
              ? `Payment verified by ${res.provider?.toUpperCase() || 'gateway'} and synced to your wallet.`
              : `Payment confirmed by ${res.provider?.toUpperCase() || 'gateway'} server API. Wallet balance will sync once automatic server crediting is enabled.`
          );
          await onRefreshWallet();
        } else if (res.status === 'failed') {
          setOutcome('failed');
          setStatusMessage(res.message || 'Payment failed according to the payment gateway.');
        } else {
          setOutcome('pending');
          setStatusMessage(
            res.message || 'Still awaiting bank confirmation. Please check again in a few moments.'
          );
        }
        return;
      }

      await onRefreshWallet();
      setOutcome('pending');
      setStatusMessage(
        'No automated gateway confirmation found yet. Connect Razorpay or Cashfree server keys to enable live verification.'
      );
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleRetry = () => {
    setOrderRef(generateOrderReference('CZ'));
    setGatewayOrderId('');
    setGatewayVerifiedPaymentId('');
    setOutcome('pending');
    setStatusMessage('');
    launchedUpiRef.current = false;
    setStep('amount');
  };

  const upiApps: Array<{
    id: PaymentMethod;
    name: string;
    subtitle: string;
    href: string;
    accent: string;
  }> = upiLinks
    ? [
        {
          id: 'gpay',
          name: 'Google Pay',
          subtitle: 'GPay UPI',
          href: upiLinks.gpay,
          accent: 'border-[#2563EB]/30 hover:border-[#2563EB] hover:bg-[#EFF6FF]',
        },
        {
          id: 'phonepe',
          name: 'PhonePe',
          subtitle: 'Fast UPI',
          href: upiLinks.phonepe,
          accent: 'border-[#7C3AED]/30 hover:border-[#7C3AED] hover:bg-[#F5F3FF]',
        },
        {
          id: 'paytm',
          name: 'Paytm',
          subtitle: 'Paytm UPI',
          href: upiLinks.paytm,
          accent: 'border-[#0284C7]/30 hover:border-[#0284C7] hover:bg-[#F0F9FF]',
        },
        {
          id: 'bhim',
          name: 'BHIM',
          subtitle: 'NPCI UPI',
          href: upiLinks.bhim,
          accent: 'border-slate-200 hover:border-[#2563EB] hover:bg-slate-50',
        },
      ]
    : [];

  const activeIdx = step === 'amount' ? 0 : step === 'pay' ? 1 : 2;
  const progressPct = activeIdx === 0 ? 33.33 : activeIdx === 1 ? 66.66 : 100;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-money-modal-title"
    >
      <div
        className="relative overflow-hidden w-full max-w-md bg-white border-t sm:border border-slate-200 rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {step === 'pay' && (
              <button
                type="button"
                onClick={() => setStep('amount')}
                aria-label="Back to amount selection"
                className="p-2 rounded-lg bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h3
                id="add-money-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                {step === 'amount'
                  ? 'Add Money'
                  : step === 'pay'
                    ? 'Select UPI App'
                    : 'Payment Status'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {step === 'amount'
                  ? `Limits: ₹${summary.minAmount.toLocaleString('en-IN')} – ₹${summary.maxAmount.toLocaleString('en-IN')} per transaction`
                  : step === 'pay'
                    ? `Order ${orderRef} · Exact amount prefilled`
                    : `Order ${orderRef}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Smooth Animated Stepper Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-medium">
            {(['Amount', 'Pay', 'Status'] as const).map((label, idx) => (
              <span
                key={label}
                className={`transition-colors duration-200 ${
                  idx === activeIdx
                    ? 'text-[#2563EB] font-semibold'
                    : idx < activeIdx
                      ? 'text-slate-700'
                      : 'text-slate-400'
                }`}
              >
                {idx + 1}. {label}
              </span>
            ))}
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] cz-bar-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {!addMoneyEnabled ? (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center space-y-2.5">
            <Smartphone className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">Add Money Unavailable</p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Direct UPI payments are currently paused or a merchant UPI ID / payment gateway has not been configured yet.
            </p>
          </div>
        ) : step === 'amount' ? (
          <div className="space-y-4">
            {/* Amount Presets */}
            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">
                Select Amount
              </p>
              <div className="grid grid-cols-3 gap-2">
                {PRESET_AMOUNTS.map((amt) => {
                  const disabled = amt < summary.minAmount || amt > summary.maxAmount;
                  const active = selectedAmount === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedAmount(amt)}
                      className={`min-h-[44px] py-2.5 rounded-xl font-mono text-sm font-bold border transition-all duration-200 disabled:opacity-35 tabular-nums cursor-pointer active:scale-[0.98] ${
                        active
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-[0_2px_8px_-2px_rgba(37,99,235,0.45)]'
                          : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-[#2563EB] hover:bg-white'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Amount */}
            <div>
              <label
                htmlFor="cz-custom-recharge-amount"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Custom Amount (₹)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-bold text-[#2563EB]">
                  ₹
                </span>
                <input
                  id="cz-custom-recharge-amount"
                  type="number"
                  inputMode="numeric"
                  min={summary.minAmount}
                  max={summary.maxAmount}
                  value={selectedAmount || ''}
                  onChange={(e) => {
                    if (e.target.value === '') {
                      setSelectedAmount(0);
                      return;
                    }
                    const parsed = Number(e.target.value);
                    setSelectedAmount(Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0);
                  }}
                  placeholder={`${summary.minAmount} – ${summary.maxAmount}`}
                  className="w-full min-h-[46px] bg-white border border-slate-300 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 outline-none rounded-xl pl-8 pr-4 py-2.5 text-base font-mono font-bold text-slate-900 tabular-nums"
                />
              </div>
              {!summary.valid && summary.error && (
                <p className="text-[11px] text-rose-600 mt-1 font-medium">{summary.error}</p>
              )}
            </div>

            {/* Summary Card */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Selected Amount</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatRupees(summary.baseAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Payment Fee</span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {summary.feeAmount > 0 ? formatRupees(summary.feeAmount) : '₹0 · Free'}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  Total Payable
                </span>
                <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatRupees(summary.totalPayable)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span>
                  {gatewayReady
                    ? `${capabilities?.activeProvider === 'cashfree' ? 'Cashfree' : 'Razorpay'} server-verified order`
                    : 'Direct UPI app launch · Exact amount prefilled'}
                </span>
              </div>
            </div>

            {!isVerified && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900">
                Please verify your email address before adding funds.
              </div>
            )}

            <button
              type="button"
              onClick={handleProceedToPay}
              disabled={!summary.valid || !isVerified || creatingOrder}
              className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {creatingOrder ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating Order...
                </>
              ) : (
                <>
                  Pay Now · {formatRupees(summary.totalPayable)}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        ) : step === 'pay' ? (
          <div className="space-y-4">
            {/* Compact Amount Banner */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Payable
                </p>
                <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {formatRupees(summary.totalPayable)}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  To: {config.merchantName}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-700">
                  <ShieldCheck className="w-3 h-3 text-[#2563EB]" />
                  INR
                </span>
                <p className="text-[10px] font-mono text-slate-500 mt-1">{orderRef}</p>
              </div>
            </div>

            {upiIntentAvailable && upiLinks ? (
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-700">
                  Tap your UPI app below — exact amount{' '}
                  <strong className="text-slate-900">{formatRupees(summary.totalPayable)}</strong>{' '}
                  is already prefilled:
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  {upiApps.map((app) => (
                    <a
                      key={app.id}
                      href={app.href}
                      onClick={() => handleLaunchUpiApp(app.id)}
                      className={`flex items-center justify-between gap-2 p-3 min-h-[54px] rounded-xl bg-white border transition-colors ${app.accent}`}
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900">{app.name}</p>
                        <p className="text-[11px] text-slate-500">{app.subtitle}</p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                    </a>
                  ))}
                </div>

                <a
                  href={upiLinks.genericUpi}
                  onClick={() => handleLaunchUpiApp('upi_intent')}
                  className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <Smartphone className="w-4 h-4" />
                  Open Any Other UPI App ({formatRupees(summary.totalPayable)})
                </a>

                {config.upiId && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500">
                        Merchant UPI ID
                      </p>
                      <p className="font-mono text-xs text-slate-900 truncate">{config.upiId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100 shrink-0 transition-colors cursor-pointer"
                    >
                      {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUpi ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-900 leading-relaxed">
                {gatewayOrderId
                  ? `Gateway order ${gatewayOrderId} created. Tap Check Status below once payment completes.`
                  : 'Direct UPI app launch requires a valid merchant UPI ID configured in Super Admin Payment Settings.'}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleProceedToStatus}
                className="min-h-[42px] py-2.5 px-3 rounded-xl bg-[#EFF6FF] border border-blue-200 text-[#2563EB] font-semibold text-xs hover:bg-blue-100 transition-colors cursor-pointer"
              >
                Check Payment Status
              </button>
              <button
                type="button"
                onClick={handleCancelPayment}
                className="min-h-[42px] py-2.5 px-3 rounded-xl bg-slate-100 text-slate-700 font-semibold text-xs hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel Payment
              </button>
            </div>

            <p className="text-[11px] text-slate-500 text-center leading-relaxed">
              Wallet is credited only after server-side payment verification. Returning from your UPI app never adds balance automatically.
            </p>
          </div>
        ) : (
          /* STEP 3: CLEAN PAYMENT STATUS SCREEN */
          <div className="space-y-4">
            <div
              className={`rounded-2xl p-5 text-center space-y-2.5 border ${
                outcome === 'success'
                  ? 'bg-emerald-50 border-emerald-200'
                  : outcome === 'failed'
                    ? 'bg-rose-50 border-rose-200'
                    : outcome === 'cancelled'
                      ? 'bg-slate-50 border-slate-200'
                      : 'bg-amber-50 border-amber-200'
              }`}
            >
              <div
                className={`w-12 h-12 mx-auto rounded-full flex items-center justify-center ${
                  outcome === 'success'
                    ? 'bg-emerald-100 text-emerald-600'
                    : outcome === 'failed'
                      ? 'bg-rose-100 text-rose-600'
                      : outcome === 'cancelled'
                        ? 'bg-slate-200 text-slate-600'
                        : 'bg-amber-100 text-amber-600'
                }`}
              >
                {outcome === 'success' ? (
                  <CheckCircle2 className="w-7 h-7" />
                ) : outcome === 'failed' ? (
                  <AlertCircle className="w-7 h-7" />
                ) : outcome === 'cancelled' ? (
                  <Ban className="w-7 h-7" />
                ) : (
                  <Clock className="w-7 h-7" />
                )}
              </div>

              <h4 className="font-display text-xl font-bold text-slate-900">
                {outcome === 'success'
                  ? 'Payment Verified'
                  : outcome === 'failed'
                    ? 'Payment Failed'
                    : outcome === 'cancelled'
                      ? 'Payment Cancelled'
                      : 'Payment Pending'}
              </h4>
              <p className="text-xs text-slate-600 leading-relaxed">{statusMessage}</p>

              <div className="pt-2.5 border-t border-black/10 grid grid-cols-2 gap-2 text-left text-xs">
                <div>
                  <p className="text-slate-500">Order ID</p>
                  <p className="font-mono font-semibold text-slate-900 truncate">{orderRef}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-500">Amount</p>
                  <p className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatRupees(summary.totalPayable)}
                  </p>
                </div>
                {gatewayVerifiedPaymentId && (
                  <div className="col-span-2">
                    <p className="text-slate-500">Payment ID</p>
                    <p className="font-mono font-semibold text-slate-900 truncate">
                      {gatewayVerifiedPaymentId}
                    </p>
                  </div>
                )}
                {outcome === 'success' && (
                  <div className="col-span-2 flex items-center justify-between pt-1">
                    <span className="text-slate-500">Current Wallet Balance</span>
                    <span className="font-mono font-bold text-emerald-700 tabular-nums">
                      {formatRupees(availableBalance)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {outcome === 'pending' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleCheckStatus}
                  disabled={checkingStatus}
                  className="w-full min-h-[46px] py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                  {checkingStatus ? 'Checking Status...' : 'Check Payment Status'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-100 text-slate-800 font-semibold text-xs hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Return to Wallet
                </button>
              </div>
            )}

            {outcome === 'success' && (
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                Continue to Wallet
              </button>
            )}

            {(outcome === 'failed' || outcome === 'cancelled') && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="min-h-[44px] py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  {outcome === 'failed' ? 'Retry Payment' : 'Try Again'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] py-3 rounded-xl bg-slate-100 text-slate-800 font-semibold text-xs hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Back to Wallet
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
