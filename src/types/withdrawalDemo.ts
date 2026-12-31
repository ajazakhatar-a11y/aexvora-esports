export type DemoWithdrawalStatus =
  | 'pending'
  | 'under_review'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export const DEMO_WITHDRAWAL_STATUSES: readonly DemoWithdrawalStatus[] = [
  'pending',
  'under_review',
  'processing',
  'completed',
  'failed',
  'cancelled',
] as const;

export const DEMO_WITHDRAWAL_STATUS_LABELS: Record<DemoWithdrawalStatus, string> = {
  pending: 'Pending',
  under_review: 'Under Review',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export interface DemoWithdrawalStatusEvent {
  id: string;
  fromStatus: DemoWithdrawalStatus | 'created';
  toStatus: DemoWithdrawalStatus;
  actorId: string;
  actorRole: 'player' | 'admin' | 'super_admin' | 'system';
  note: string;
  timestamp: string; // ISO string
}

export type DemoDestinationPresetId = 'demo_upi_primary' | 'demo_upi_backup' | 'demo_bank_masked';

export interface DemoDestinationPreset {
  id: DemoDestinationPresetId;
  type: 'demo_upi' | 'demo_bank';
  label: string;
  maskedValue: string;
  helperText: string;
}

/**
 * Placeholder destinations only. No real bank credentials, IFSC codes,
 * account numbers, UPI PINs, or sensitive financial inputs are collected.
 */
export const DEMO_DESTINATION_PRESETS: readonly DemoDestinationPreset[] = [
  {
    id: 'demo_upi_primary',
    type: 'demo_upi',
    label: 'Demo UPI Handle (Primary)',
    maskedValue: 'player-demo@example-upi',
    helperText: 'Simulated destination for UI testing only',
  },
  {
    id: 'demo_upi_backup',
    type: 'demo_upi',
    label: 'Demo UPI Handle (Backup)',
    maskedValue: 'backup-demo@example-upi',
    helperText: 'Simulated destination for UI testing only',
  },
  {
    id: 'demo_bank_masked',
    type: 'demo_bank',
    label: 'Demo Bank Account (Placeholder)',
    maskedValue: 'DEMO BANK ·••• 0000',
    helperText: 'No real account details stored',
  },
] as const;

export interface DemoWithdrawalRequest {
  requestId: string;
  userId: string;
  username: string;
  displayAmount: number;
  currency: 'INR';
  destinationPresetId: DemoDestinationPresetId;
  destinationType: 'demo_upi' | 'demo_bank';
  destinationLabel: string;
  destinationMasked: string;
  idempotencyKey: string;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
  status: DemoWithdrawalStatus;
  adminNote: string;
  simulated: true;
  providerReference: null;
  statusHistory: DemoWithdrawalStatusEvent[];
}

export interface DemoWithdrawalConfig {
  minAmount: number;
  maxAmount: number;
  dailyLimit: number;
  availabilityEnabled: boolean;
  availabilityMessage: string;
  updatedAt: string; // ISO string
  updatedBy: string;
}

export const DEFAULT_DEMO_WITHDRAWAL_CONFIG: DemoWithdrawalConfig = {
  minAmount: 100,
  maxAmount: 10000,
  dailyLimit: 25000,
  availabilityEnabled: true,
  availabilityMessage:
    'Demo withdrawal requests are open for workflow testing. Real-money payouts are not active in this phase.',
  updatedAt: new Date(0).toISOString(),
  updatedBy: 'system',
};
