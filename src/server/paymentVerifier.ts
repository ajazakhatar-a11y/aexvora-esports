import crypto from 'node:crypto';
import { PaymentProviderMode, TopupRequestStatus } from '../types';
import { canTransitionTopupStatus } from '../services/paymentGatewayService';

export interface GatewayWebhookVerificationInput {
  provider: Exclude<PaymentProviderMode, 'manual_upi'>;
  rawBody: string;
  signature: string;
  webhookSecret: string;
  timestampHeader?: string;
}

export interface GatewayWebhookVerificationResult {
  valid: boolean;
  reason?: string;
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  const bufA = Buffer.from(cleanA, 'utf8');
  const bufB = Buffer.from(cleanB, 'utf8');
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Razorpay HMAC-SHA256 webhook signature (`X-Razorpay-Signature`)
 * or Cashfree HMAC-SHA256 webhook signature (`x-webhook-signature` over timestamp + rawBody).
 */
export function verifyGatewayWebhookSignature(
  input: GatewayWebhookVerificationInput
): GatewayWebhookVerificationResult {
  if (!input.webhookSecret || !input.signature || !input.rawBody) {
    return { valid: false, reason: 'Missing webhook secret, signature, or payload.' };
  }

  if (input.provider === 'razorpay') {
    const expected = crypto
      .createHmac('sha256', input.webhookSecret)
      .update(input.rawBody)
      .digest('hex');
    const valid = timingSafeHexEqual(expected, input.signature);
    return valid
      ? { valid: true }
      : { valid: false, reason: 'Invalid Razorpay webhook signature.' };
  }

  if (input.provider === 'cashfree') {
    if (!input.timestampHeader) {
      return { valid: false, reason: 'Missing Cashfree x-webhook-timestamp header.' };
    }
    const expectedBase64 = crypto
      .createHmac('sha256', input.webhookSecret)
      .update(`${input.timestampHeader}${input.rawBody}`)
      .digest('base64');
    const bufA = Buffer.from(expectedBase64, 'utf8');
    const bufB = Buffer.from(input.signature.trim(), 'utf8');
    const valid = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
    return valid
      ? { valid: true }
      : { valid: false, reason: 'Invalid Cashfree webhook signature.' };
  }

  return { valid: false, reason: 'Unsupported payment provider.' };
}

/**
 * Verifies Razorpay checkout payment signature (`order_id|payment_id`).
 */
export function verifyRazorpayCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  if (!params.orderId || !params.paymentId || !params.signature || !params.keySecret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, params.signature);
}

/**
 * Validates that a gateway callback payload matches the expected order amount (in INR),
 * currency ('INR'), and allowed top-up status transition.
 */
export function validateGatewaySettlementPayload(params: {
  expectedAmountInr: number;
  receivedAmountInr: number;
  currency: string;
  currentStatus: TopupRequestStatus;
  nextStatus: TopupRequestStatus;
}): { ok: boolean; error?: string } {
  if (params.currency.toUpperCase() !== 'INR') {
    return { ok: false, error: `Unsupported currency: ${params.currency}` };
  }
  const expected = Math.trunc(Number(params.expectedAmountInr));
  const received = Math.trunc(Number(params.receivedAmountInr));
  if (!Number.isFinite(expected) || !Number.isFinite(received) || expected <= 0 || expected !== received) {
    return {
      ok: false,
      error: `Amount mismatch: expected ₹${expected}, got ₹${received}`,
    };
  }
  if (!canTransitionTopupStatus(params.currentStatus, params.nextStatus)) {
    return {
      ok: false,
      error: `Invalid state transition from ${params.currentStatus} to ${params.nextStatus}`,
    };
  }
  return { ok: true };
}
