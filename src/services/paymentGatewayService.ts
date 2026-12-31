import { PaymentProviderMode, TopupRequestStatus } from '../types';

export const ALLOWED_TOPUP_TRANSITIONS: Record<TopupRequestStatus, readonly TopupRequestStatus[]> = {
  created: ['payment_submitted', 'pending', 'verification_pending', 'cancelled', 'expired', 'failed'],
  pending: ['verification_pending', 'verified', 'approved', 'rejected', 'failed', 'cancelled', 'expired'],
  payment_submitted: ['verification_pending', 'verified', 'approved', 'rejected', 'failed', 'expired'],
  verification_pending: ['verified', 'approved', 'rejected', 'failed', 'cancelled', 'expired'],
  verified: ['approved', 'success', 'reversed', 'refunded', 'failed'],
  approved: ['reversed', 'refunded'],
  success: ['reversed', 'refunded'],
  rejected: [],
  failed: [],
  cancelled: [],
  expired: [],
  refunded: [],
  reversed: [],
};

export function canTransitionTopupStatus(
  from: TopupRequestStatus,
  to: TopupRequestStatus
): boolean {
  const allowed = ALLOWED_TOPUP_TRANSITIONS[from] || [];
  return allowed.includes(to);
}

export function isPendingTopupStatus(status: TopupRequestStatus): boolean {
  return (
    status === 'pending' ||
    status === 'created' ||
    status === 'payment_submitted' ||
    status === 'verification_pending'
  );
}

export function isCreditedTopupStatus(status: TopupRequestStatus): boolean {
  return status === 'approved' || status === 'success';
}

export function isRejectedOrFailedTopupStatus(status: TopupRequestStatus): boolean {
  return (
    status === 'rejected' ||
    status === 'failed' ||
    status === 'cancelled' ||
    status === 'expired' ||
    status === 'reversed' ||
    status === 'refunded'
  );
}

export function isValidUpiId(upiId?: string | null): boolean {
  if (!upiId || typeof upiId !== 'string') return false;
  const clean = upiId.trim();
  return (
    clean.length >= 3 &&
    clean.length <= 100 &&
    /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(clean)
  );
}

export interface UpiIntentLinks {
  genericUpi: string;
  phonepe: string;
  gpay: string;
  paytm: string;
  bhim: string;
}

export function generateOrderReference(prefix = 'CZ'): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}${ts}${rand}`.replace(/[^A-Z0-9_-]/g, '').slice(0, 28);
}

export interface RechargeSummary {
  baseAmount: number;
  feeAmount: number;
  totalPayable: number;
  minAmount: number;
  maxAmount: number;
  valid: boolean;
  error?: string;
}

export function calculateRechargeSummary(params: {
  amount: number;
  minAmount?: number;
  maxAmount?: number;
  feeFlat?: number;
  feePercent?: number;
}): RechargeSummary {
  const minAmount = Math.max(1, Math.min(50000, Math.trunc(params.minAmount ?? 10)));
  const maxAmount = Math.max(minAmount, Math.min(50000, Math.trunc(params.maxAmount ?? 50000)));
  const baseAmount = Math.trunc(Number(params.amount) || 0);
  const feeFlat = Math.max(0, Math.min(500, Math.trunc(params.feeFlat ?? 0)));
  const feePercent = Math.max(0, Math.min(10, Number(params.feePercent) || 0));

  if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
    return {
      baseAmount: 0,
      feeAmount: 0,
      totalPayable: 0,
      minAmount,
      maxAmount,
      valid: false,
      error: `Enter an amount between ₹${minAmount.toLocaleString('en-IN')} and ₹${maxAmount.toLocaleString('en-IN')}.`,
    };
  }
  if (baseAmount < minAmount) {
    return {
      baseAmount,
      feeAmount: 0,
      totalPayable: baseAmount,
      minAmount,
      maxAmount,
      valid: false,
      error: `Minimum recharge amount is ₹${minAmount.toLocaleString('en-IN')}.`,
    };
  }
  if (baseAmount > maxAmount) {
    return {
      baseAmount,
      feeAmount: 0,
      totalPayable: baseAmount,
      minAmount,
      maxAmount,
      valid: false,
      error: `Maximum recharge amount is ₹${maxAmount.toLocaleString('en-IN')}.`,
    };
  }

  const feeAmount = Math.round(feeFlat + (baseAmount * feePercent) / 100);
  const totalPayable = baseAmount + feeAmount;
  return {
    baseAmount,
    feeAmount,
    totalPayable,
    minAmount,
    maxAmount,
    valid: true,
  };
}

export function buildUpiIntentLinks(params: {
  upiId: string;
  merchantName: string;
  amount: number;
  note?: string;
  transactionRef?: string;
}): UpiIntentLinks | null {
  const cleanUpi = params.upiId.trim();
  if (!isValidUpiId(cleanUpi)) return null;

  const cleanAmount = Math.max(1, Math.min(55500, Math.trunc(Number(params.amount) || 0)));
  const tr = (params.transactionRef || generateOrderReference('CZ'))
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 35);
  const queryParams = new URLSearchParams({
    pa: cleanUpi,
    pn: (params.merchantName || 'CLUTCHZONE').trim().slice(0, 60),
    am: cleanAmount.toFixed(2),
    cu: 'INR',
    tr,
    tn: (params.note || `CLUTCHZONE Recharge ${tr}`).trim().slice(0, 60),
  });
  const qs = queryParams.toString();
  return {
    genericUpi: `upi://pay?${qs}`,
    phonepe: `phonepe://pay?${qs}`,
    gpay: `tez://upi/pay?${qs}`,
    paytm: `paytmmp://pay?${qs}`,
    bhim: `bhim://upi/pay?${qs}`,
  };
}

export interface PaymentRefValidation {
  valid: boolean;
  clean: string;
  kind: 'npci_rrn' | 'fampay_id' | 'gateway_or_ref' | 'invalid';
  hint?: string;
}

export function validatePaymentReference(raw: string): PaymentRefValidation {
  const clean = (raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (clean.length < 6 || clean.length > 64 || !/^[A-Z0-9_-]+$/.test(clean)) {
    return {
      valid: false,
      clean,
      kind: 'invalid',
      hint: 'Enter 6–64 letters/numbers (12-digit Bank UTR / NPCI RRN preferred).',
    };
  }
  if (/^\d{12}$/.test(clean)) {
    return {
      valid: true,
      clean,
      kind: 'npci_rrn',
      hint: 'Valid 12-digit NPCI UTR/RRN detected — matches bank passbook & UPI receipt.',
    };
  }
  if (/^FAM[A-Z0-9_-]{3,}$/.test(clean)) {
    return {
      valid: true,
      clean,
      kind: 'fampay_id',
      hint: 'FamPay Order ID detected. If your FamPay receipt shows a 12-digit UTR/RRN, prefer entering that 12-digit number so bank verification is instant.',
    };
  }
  return {
    valid: true,
    clean,
    kind: 'gateway_or_ref',
    hint: 'Reference captured. Admin will verify settlement in the linked bank account statement.',
  };
}

export interface GatewayCapabilities {
  gatewayConfigured: boolean;
  activeProvider: PaymentProviderMode;
  razorpayConfigured?: boolean;
  cashfreeConfigured?: boolean;
  serverAutoCreditEnabled?: boolean;
  smsConfigured: boolean;
  modeLabel: string;
}

export async function fetchGatewayCapabilities(): Promise<GatewayCapabilities> {
  const fallback: GatewayCapabilities = {
    gatewayConfigured: false,
    activeProvider: 'manual_upi',
    razorpayConfigured: false,
    cashfreeConfigured: false,
    serverAutoCreditEnabled: false,
    smsConfigured: false,
    modeLabel: 'Direct UPI Intent + Bank Statement Verification',
  };

  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return fallback;
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2200);
    const res = await fetch('/api/payments/health', { signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return fallback;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return fallback;
    const data = (await res.json()) as Partial<GatewayCapabilities>;
    return {
      gatewayConfigured: Boolean(data.gatewayConfigured),
      activeProvider:
        data.activeProvider === 'razorpay' || data.activeProvider === 'cashfree'
          ? data.activeProvider
          : 'manual_upi',
      razorpayConfigured: Boolean(data.razorpayConfigured),
      cashfreeConfigured: Boolean(data.cashfreeConfigured),
      serverAutoCreditEnabled: Boolean(data.serverAutoCreditEnabled),
      smsConfigured: Boolean(data.smsConfigured),
      modeLabel:
        typeof data.modeLabel === 'string' && data.modeLabel
          ? data.modeLabel
          : fallback.modeLabel,
    };
  } catch {
    return fallback;
  }
}

export interface GatewayOrderResponse {
  ok: boolean;
  provider?: PaymentProviderMode;
  orderId?: string;
  receipt?: string;
  amountInr?: number;
  amountPaise?: number;
  currency?: 'INR';
  keyId?: string;
  paymentSessionId?: string;
  error?: string;
}

export async function createServerPaymentOrder(params: {
  amountInr: number;
  baseAmountInr: number;
  feeAmountInr: number;
  orderRef: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  preferredProvider?: PaymentProviderMode;
}): Promise<GatewayOrderResponse> {
  try {
    const res = await fetch('/api/payments/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        error: 'Payment server returned an unexpected response.',
      };
    }
    const data = (await res.json()) as GatewayOrderResponse & { error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || 'Could not create gateway order.' };
    }
    return { ...data, ok: true };
  } catch {
    return { ok: false, error: 'Payment server is unreachable right now.' };
  }
}

export interface GatewayStatusResponse {
  ok: boolean;
  orderId: string;
  status: 'pending' | 'verified' | 'failed' | 'unconfigured';
  provider?: PaymentProviderMode;
  paymentId?: string;
  amountInr?: number;
  currency?: string;
  message?: string;
}

export async function checkServerPaymentStatus(orderId: string): Promise<GatewayStatusResponse> {
  try {
    const res = await fetch(`/api/payments/status/${encodeURIComponent(orderId)}`);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        orderId,
        status: 'unconfigured',
        message: 'Live gateway status check is unavailable right now.',
      };
    }
    const data = (await res.json()) as Partial<GatewayStatusResponse> & { error?: string };
    if (!res.ok) {
      return {
        ok: false,
        orderId,
        status: res.status === 503 || res.status === 501 ? 'unconfigured' : 'pending',
        message: data.error || 'Unable to verify payment status with gateway yet.',
      };
    }
    return {
      ok: true,
      orderId,
      status:
        data.status === 'verified' || data.status === 'failed' ? data.status : 'pending',
      provider: data.provider,
      paymentId: data.paymentId,
      amountInr: data.amountInr,
      currency: data.currency,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      orderId,
      status: 'unconfigured',
      message: 'Network error while checking payment status.',
    };
  }
}
