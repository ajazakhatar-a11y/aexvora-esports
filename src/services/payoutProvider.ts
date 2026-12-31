/**
 * Isolated Payout Provider Interface (Future Authorized Integration Only)
 *
 * IMPORTANT:
 * - No RazorpayX API calls, fake success responses, or payout credentials exist here.
 * - Real payout execution MUST occur strictly on a secure server-side backend
 *   with IAM-verified database transactions, webhook HMAC verification, and
 *   idempotency persistence.
 */

export type PayoutProviderId = 'unconfigured' | 'razorpayx';

export type PayoutProviderState =
  | 'queued'
  | 'processing'
  | 'processed'
  | 'failed'
  | 'reversed'
  | 'cancelled';

export interface PayoutInitiationRequest {
  /** Internal unique withdrawal request ID */
  withdrawalRequestId: string;
  /** Authenticated player user ID */
  userId: string;
  /** Verified payout amount in integer paise (server-computed) */
  amountPaise: number;
  currency: 'INR';
  /** Mandatory unique key to prevent duplicate payouts on network retries */
  idempotencyKey: string;
  /** Server-side reference to a verified beneficiary token (never raw creds from client) */
  fundAccountReference: string;
  narration: string;
}

export interface PayoutInitiationResult {
  provider: PayoutProviderId;
  providerPayoutId: string;
  providerUtr: string | null;
  state: PayoutProviderState;
  initiatedAt: string;
}

export interface PayoutWebhookVerificationInput {
  rawBody: string;
  signatureHeader: string;
  eventId: string;
  receivedAt: string;
}

export interface PayoutWebhookVerificationResult {
  verified: boolean;
  providerEventId: string;
  providerPayoutId: string | null;
  mappedState: PayoutProviderState | null;
  failureCode: string | null;
  failureReason: string | null;
}

export interface PayoutReconciliationResult {
  providerPayoutId: string;
  state: PayoutProviderState;
  providerUtr: string | null;
  reconciledAt: string;
}

export interface PayoutFailureDetails {
  code: string;
  reason: string;
  retryable: boolean;
  refundEligible: boolean;
  occurredAt: string;
}

export interface PayoutAuditEvent {
  auditId: string;
  withdrawalRequestId: string;
  provider: PayoutProviderId;
  action:
    | 'payout_requested'
    | 'payout_initiated'
    | 'webhook_received'
    | 'status_reconciled'
    | 'payout_failed'
    | 'funds_released';
  actorId: string;
  actorRole: 'server' | 'webhook' | 'admin' | 'super_admin';
  idempotencyKey: string;
  providerReference: string | null;
  metadataSummary: string;
  createdAt: string;
}

export interface PayoutProviderCapabilities {
  provider: PayoutProviderId;
  configured: boolean;
  supportsServerInitiation: boolean;
  supportsWebhookVerification: boolean;
  supportsIdempotency: boolean;
  supportsStatusReconciliation: boolean;
  supportsAuditLogging: boolean;
  statusNote: string;
}

export interface PayoutProvider {
  readonly providerId: PayoutProviderId;
  getCapabilities(): PayoutProviderCapabilities;
  initiatePayout(request: PayoutInitiationRequest): Promise<PayoutInitiationResult>;
  verifyWebhook(input: PayoutWebhookVerificationInput): Promise<PayoutWebhookVerificationResult>;
  reconcileStatus(providerPayoutId: string): Promise<PayoutReconciliationResult>;
}

/**
 * Default placeholder adapter used during the UI / Demo Workflow phase.
 * Always fails closed instead of simulating fake bank transfers or fake API responses.
 */
export class UnconfiguredPayoutProvider implements PayoutProvider {
  readonly providerId: PayoutProviderId = 'unconfigured';

  getCapabilities(): PayoutProviderCapabilities {
    return {
      provider: 'unconfigured',
      configured: false,
      supportsServerInitiation: true,
      supportsWebhookVerification: true,
      supportsIdempotency: true,
      supportsStatusReconciliation: true,
      supportsAuditLogging: true,
      statusNote:
        'RazorpayX is not connected in this demo phase. Real-money payouts require server-side authorization and verified webhook secrets.',
    };
  }

  async initiatePayout(): Promise<PayoutInitiationResult> {
    throw new Error(
      'Payout provider is not configured. Real-money transfers are disabled in demo mode.'
    );
  }

  async verifyWebhook(): Promise<PayoutWebhookVerificationResult> {
    throw new Error(
      'Payout webhook verification is not configured. Configure server-side secrets before enabling webhooks.'
    );
  }

  async reconcileStatus(): Promise<PayoutReconciliationResult> {
    throw new Error(
      'Payout reconciliation is not configured. Real-money payout checks are disabled in demo mode.'
    );
  }
}

export const activePayoutProvider: PayoutProvider = new UnconfiguredPayoutProvider();
