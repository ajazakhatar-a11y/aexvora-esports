/**
 * Verification specification for the Dirty Dozen security payloads against firestore.rules.
 * Executed against Firebase Rules Emulator when available.
 */
export interface SecurityTestCase {
  id: string;
  description: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  { id: 'DD-01', description: 'Self-admin role assignment on user creation', operation: 'create', path: '/users/attacker', expected: 'PERMISSION_DENIED' },
  { id: 'DD-02', description: 'Shadow role field injection on user update', operation: 'update', path: '/users/attacker', expected: 'PERMISSION_DENIED' },
  { id: 'DD-03', description: 'Non-super-admin writing to /admins', operation: 'create', path: '/admins/attacker', expected: 'PERMISSION_DENIED' },
  { id: 'DD-04', description: 'Unverified email spoofing admin privilege', operation: 'create', path: '/tournaments/t_spoof', expected: 'PERMISSION_DENIED' },
  { id: 'DD-05', description: 'Non-owner reading private PII account document', operation: 'get', path: '/users/victim/private/account', expected: 'PERMISSION_DENIED' },
  { id: 'DD-06', description: 'Non-participant reading match room credentials', operation: 'get', path: '/matches/m1/private/room', expected: 'PERMISSION_DENIED' },
  { id: 'DD-07', description: 'Participant reading room credentials before roomPublished=true', operation: 'get', path: '/matches/m1/private/room', expected: 'PERMISSION_DENIED' },
  { id: 'DD-08', description: 'Direct tournament slot counter tampering without registration', operation: 'update', path: '/tournaments/t1', expected: 'PERMISSION_DENIED' },
  { id: 'DD-09', description: 'Player tampering with verified/published match result', operation: 'update', path: '/results/r1', expected: 'PERMISSION_DENIED' },
  { id: 'DD-10', description: 'Player minting points in virtualWallets', operation: 'update', path: '/virtualWallets/attacker', expected: 'PERMISSION_DENIED' },
  { id: 'DD-11', description: 'Deleting or mutating immutable adminLogs', operation: 'delete', path: '/adminLogs/log1', expected: 'PERMISSION_DENIED' },
  { id: 'DD-12', description: 'Path ID poisoning with invalid oversized document ID', operation: 'create', path: '/reports/' + 'x'.repeat(200), expected: 'PERMISSION_DENIED' },
];

export const PAYMENT_SECURITY_CASES: SecurityTestCase[] = [
  { id: 'PAY-01', description: 'Player self-approving a walletTopupRequests record on create or update', operation: 'update', path: '/walletTopupRequests/utr_412345678901', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-02', description: 'Super Admin approving top-up without matching atomic walletTransactions credit', operation: 'update', path: '/walletTopupRequests/utr_412345678901', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-03', description: 'Player replaying an already submitted deterministic UTR request ID', operation: 'create', path: '/walletTopupRequests/utr_412345678901', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-04', description: 'Player attempting to reverse or spoof a credited top-up or verificationSource', operation: 'create', path: '/walletTopupRequests/utr_999999999999', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-05', description: 'Standard Admin (non-Super-Admin) modifying paymentSettings or withdrawal payouts', operation: 'update', path: '/walletWithdrawalRequests/wdreq_1', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-06', description: 'Player forging admin_payment_alert notification to spoof wallet alerts', operation: 'create', path: '/notifications/ntf_spoof', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-07', description: 'Deleting active tournament with registeredCount > 0 before cancel/refund', operation: 'delete', path: '/tournaments/trn_active', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-08', description: 'Player submitting unreserved withdrawal without matching wdr_res_ hold ledger tx', operation: 'create', path: '/walletWithdrawalRequests/wdreq_unreserved', expected: 'PERMISSION_DENIED' },
  { id: 'PAY-09', description: 'Admin self-approving own kill reward request or paying without kr_pay_ transaction', operation: 'update', path: '/killRewardRequests/kr_m1_u1', expected: 'PERMISSION_DENIED' },
];


