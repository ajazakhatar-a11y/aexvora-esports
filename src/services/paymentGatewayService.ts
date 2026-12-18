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

  const cleanAmount = Math.max(1, Math.min(50000, Math.trunc(Number(params.amount) || 0)));
  const tr = (params.transactionRef || `CZ${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 35);
  const queryParams = new URLSearchParams({
    pa: cleanUpi,
    pn: (params.merchantName || 'CLUTCHZONE').trim().slice(0, 60),
    am: cleanAmount.toFixed(2),
    cu: 'INR',
    tr,
    tn: (params.note || `CLUTCHZONE Wallet Topup ${tr}`).trim().slice(0, 60),
  });
  const qs = queryParams.toString();
  return {
    genericUpi: `upi://pay?${qs}`,
    phonepe: `phonepe://pay?${qs}`,
    gpay: `tez://upi/pay?${qs}`,
    paytm: `paytmmp://pay?${qs}`,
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
      hint: 'Valid 12-digit NPCI UTR/RRN detected — matches bank passbook & PhonePe.',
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
  smsConfigured: boolean;
  modeLabel: string;
}

export async function fetchGatewayCapabilities(): Promise<GatewayCapabilities> {
  const fallback: GatewayCapabilities = {
    gatewayConfigured: false,
    activeProvider: 'manual_upi',
    smsConfigured: false,
    modeLabel: 'Manual UPI + Bank Ledger Verification',
  };

  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return fallback;
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1800);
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
