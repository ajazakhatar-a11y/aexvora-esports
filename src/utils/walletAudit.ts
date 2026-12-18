import {
  VirtualWallet,
  WalletTopupRequest,
  WalletTransaction,
  WalletTransactionType,
  WalletWithdrawalRequest,
} from '../types';
import { isCreditedTopupStatus, isRejectedOrFailedTopupStatus } from '../services/paymentGatewayService';

export interface WalletBalanceMismatch {
  userId: string;
  storedAvailable: number;
  computedNetFromLedger: number;
  delta: number;
}

export interface ReconciliationAnomaly {
  kind:
    | 'deposit_without_topup'
    | 'approved_topup_missing_ledger'
    | 'approved_withdrawal_missing_ledger'
    | 'duplicate_utr'
    | 'duplicate_idempotency_key'
    | 'negative_wallet';
  severity: 'high' | 'medium';
  id: string;
  userId?: string;
  amount?: number;
  details: string;
}

export interface WalletReconciliationReport {
  scannedAt: string;
  walletsScanned: number;
  transactionsScanned: number;
  topupsScanned: number;
  withdrawalsScanned: number;
  balanceMismatches: WalletBalanceMismatch[];
  anomalies: ReconciliationAnomaly[];
  healthy: boolean;
}

/**
 * Pure, strictly read-only financial reconciliation engine.
 * Never mutates any wallet balance or document.
 */
export function runWalletReconciliationAudit(input: {
  wallets: VirtualWallet[];
  transactions: WalletTransaction[];
  topupRequests: WalletTopupRequest[];
  withdrawalRequests: WalletWithdrawalRequest[];
}): WalletReconciliationReport {
  const { wallets, transactions, topupRequests, withdrawalRequests } = input;
  const anomalies: ReconciliationAnomaly[] = [];
  const balanceMismatches: WalletBalanceMismatch[] = [];

  const txById = new Map<string, WalletTransaction>();
  const ledgerNetByUser = new Map<string, number>();
  const idempotencyCounts = new Map<string, string[]>();

  for (const tx of transactions) {
    txById.set(tx.id, tx);
    const prevNet = ledgerNetByUser.get(tx.userId) ?? 0;
    ledgerNetByUser.set(tx.userId, prevNet + (Number(tx.amount) || 0));

    if (tx.idempotencyKey) {
      const list = idempotencyCounts.get(tx.idempotencyKey) || [];
      list.push(tx.id);
      idempotencyCounts.set(tx.idempotencyKey, list);
    }
  }

  for (const [key, ids] of idempotencyCounts.entries()) {
    if (ids.length > 1) {
      anomalies.push({
        kind: 'duplicate_idempotency_key',
        severity: 'high',
        id: key,
        details: `Idempotency key "${key}" appears ${ids.length} times (${ids.join(', ')}).`,
      });
    }
  }

  const topupById = new Map<string, WalletTopupRequest>();
  const topupsByUtr = new Map<string, WalletTopupRequest[]>();

  for (const req of topupRequests) {
    topupById.set(req.id, req);
    const normUtr = (req.utrNumber || '').trim().toUpperCase();
    if (normUtr && !isRejectedOrFailedTopupStatus(req.status)) {
      const existing = topupsByUtr.get(normUtr) || [];
      existing.push(req);
      topupsByUtr.set(normUtr, existing);
    }

    if (isCreditedTopupStatus(req.status)) {
      const expectedTx = txById.get(`topup_${req.id}`);
      if (!expectedTx) {
        anomalies.push({
          kind: 'approved_topup_missing_ledger',
          severity: 'high',
          id: req.id,
          userId: req.userId,
          amount: req.amount,
          details: `Approved deposit ${req.id} (₹${req.amount}, UTR ${req.utrNumber}) has no matching topup_${req.id} ledger transaction.`,
        });
      }
    }
  }

  for (const [utr, list] of topupsByUtr.entries()) {
    if (list.length > 1) {
      anomalies.push({
        kind: 'duplicate_utr',
        severity: 'high',
        id: utr,
        details: `UTR "${utr}" appears across ${list.length} active/approved deposit requests (${list.map((r) => r.id).join(', ')}).`,
      });
    }
  }

  for (const tx of transactions) {
    if (tx.type === 'deposit' && tx.id.startsWith('topup_')) {
      const reqId = tx.id.slice('topup_'.length);
      const matched = topupById.get(reqId);
      if (!matched || (!isCreditedTopupStatus(matched.status) && matched.status !== 'reversed' && matched.status !== 'refunded')) {
        anomalies.push({
          kind: 'deposit_without_topup',
          severity: 'high',
          id: tx.id,
          userId: tx.userId,
          amount: tx.amount,
          details: `Deposit transaction ${tx.id} (₹${tx.amount}) lacks an approved/verified top-up request.`,
        });
      }
    }
  }

  for (const wdr of withdrawalRequests) {
    const s = String(wdr.status || '').toUpperCase();
    if (s === 'PAID' || s === 'APPROVED' || s === 'SUCCESS') {
      const expectedTx = txById.get(`wdr_${wdr.id}`) || txById.get(`wdr_res_${wdr.id}`);
      if (!expectedTx) {
        anomalies.push({
          kind: 'approved_withdrawal_missing_ledger',
          severity: 'high',
          id: wdr.id,
          userId: wdr.userId,
          amount: wdr.amount,
          details: `Paid withdrawal ${wdr.id} (₹${wdr.amount} to ${wdr.maskedUpiId || wdr.upiId}) has no matching wdr_${wdr.id} or wdr_res_${wdr.id} debit transaction.`,
        });
      }
    } else if (wdr.fundsReserved && (s === 'REQUESTED' || s === 'PROCESSING' || s === 'PENDING')) {
      const holdTx = txById.get(`wdr_res_${wdr.id}`);
      if (!holdTx) {
        anomalies.push({
          kind: 'approved_withdrawal_missing_ledger',
          severity: 'high',
          id: wdr.id,
          userId: wdr.userId,
          amount: wdr.amount,
          details: `Reserved withdrawal ${wdr.id} (₹${wdr.amount}) lacks matching wdr_res_${wdr.id} hold transaction.`,
        });
      }
    } else if (wdr.fundsReserved && (s === 'FAILED' || s === 'REJECTED' || s === 'REVERSED')) {
      const relTx = txById.get(`wdr_rel_${wdr.id}`);
      if (!relTx) {
        anomalies.push({
          kind: 'approved_withdrawal_missing_ledger',
          severity: 'high',
          id: wdr.id,
          userId: wdr.userId,
          amount: wdr.amount,
          details: `Released withdrawal ${wdr.id} (${wdr.status}, ₹${wdr.amount}) lacks matching wdr_rel_${wdr.id} refund transaction.`,
        });
      }
    }
  }

  for (const wallet of wallets) {
    if (
      wallet.availablePoints < 0 ||
      (wallet.reservedPoints ?? 0) < 0 ||
      wallet.earnedPoints < 0 ||
      wallet.spentPoints < 0
    ) {
      anomalies.push({
        kind: 'negative_wallet',
        severity: 'high',
        id: wallet.userId,
        userId: wallet.userId,
        amount: wallet.availablePoints,
        details: `Wallet ${wallet.userId} contains a negative field (available=${wallet.availablePoints}, reserved=${wallet.reservedPoints ?? 0}, earned=${wallet.earnedPoints}, spent=${wallet.spentPoints}).`,
      });
    }

    const computedNet = ledgerNetByUser.get(wallet.userId) ?? 0;
    if (transactions.length > 0 && wallet.availablePoints !== computedNet) {
      balanceMismatches.push({
        userId: wallet.userId,
        storedAvailable: wallet.availablePoints,
        computedNetFromLedger: computedNet,
        delta: wallet.availablePoints - computedNet,
      });
    }
  }

  return {
    scannedAt: new Date().toISOString(),
    walletsScanned: wallets.length,
    transactionsScanned: transactions.length,
    topupsScanned: topupRequests.length,
    withdrawalsScanned: withdrawalRequests.length,
    balanceMismatches,
    anomalies,
    healthy: anomalies.length === 0 && balanceMismatches.length === 0,
  };
}

export interface TransactionFilterOptions {
  search?: string;
  type?: WalletTransactionType | 'all';
  suspiciousOnly?: boolean;
  isSuspiciousFn?: (tx: WalletTransaction) => boolean;
}

export function filterWalletTransactions(
  transactions: WalletTransaction[],
  options: TransactionFilterOptions
): WalletTransaction[] {
  const term = (options.search || '').trim().toLowerCase();
  return transactions.filter((tx) => {
    if (options.type && options.type !== 'all' && tx.type !== options.type) {
      return false;
    }
    if (options.suspiciousOnly && options.isSuspiciousFn && !options.isSuspiciousFn(tx)) {
      return false;
    }
    if (!term) return true;
    const haystack = [
      tx.id,
      tx.userId,
      tx.type,
      tx.description,
      tx.referenceId || '',
      tx.paymentReference || '',
      tx.gatewayReference || '',
      tx.tournamentId || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(term);
  });
}

function escapeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  // Guard against Excel / Sheets formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildTransactionsCsv(
  transactions: WalletTransaction[],
  usernameByUid?: Record<string, string>
): string {
  const headers = [
    'Transaction ID',
    'User ID',
    'Username',
    'Type',
    'Direction',
    'Amount (INR)',
    'Balance After (INR)',
    'Currency',
    'Status',
    'Reference / UTR',
    'Description',
    'Audit Status',
    'Created At',
  ];

  const rows = transactions.map((tx) => {
    const createdIso =
      tx.createdAt && typeof tx.createdAt.toDate === 'function'
        ? tx.createdAt.toDate().toISOString()
        : '';
    return [
      tx.id,
      tx.userId,
      usernameByUid?.[tx.userId] || '',
      tx.type,
      tx.direction || (tx.amount >= 0 ? 'credit' : 'debit'),
      tx.amount,
      tx.balanceAfter,
      tx.currency || 'INR',
      tx.status || 'completed',
      tx.paymentReference || tx.referenceId || '',
      tx.description,
      tx.reviewStatus || (tx.flagged ? 'flagged' : 'clear'),
      createdIso,
    ].map(escapeCsvCell);
  });

  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}
