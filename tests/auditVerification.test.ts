import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Timestamp } from 'firebase/firestore';
import {
  buildUpiIntentLinks,
  canTransitionTopupStatus,
  isCreditedTopupStatus,
  isPendingTopupStatus,
  isValidUpiId,
  validatePaymentReference,
} from '../src/services/paymentGatewayService';
import {
  validateGatewaySettlementPayload,
  verifyGatewayWebhookSignature,
  verifyRazorpayCheckoutSignature,
} from '../src/server/paymentVerifier';
import {
  buildTransactionsCsv,
  filterWalletTransactions,
  runWalletReconciliationAudit,
} from '../src/utils/walletAudit';
import {
  buildKillRewardRequestId,
  calculateKillRewardAmount,
} from '../src/services/killRewardService';
import { checkRegistrationWindow } from '../src/utils/tournamentRules';
import {
  isActiveWithdrawalStatus,
  isPaidWithdrawalStatus,
  isReleasedWithdrawalStatus,
  maskUpiId,
} from '../src/services/walletService';
import { DIRTY_DOZEN_CASES, PAYMENT_SECURITY_CASES } from '../firestore.rules.test';
import { VirtualWallet, WalletTopupRequest, WalletTransaction, WalletWithdrawalRequest } from '../src/types';

function fakeTimestamp(ms = 1700000000000): Timestamp {
  return Timestamp.fromMillis(ms);
}

test('Top-up state machine enforces strict transition invariants', () => {
  assert.equal(canTransitionTopupStatus('pending', 'approved'), true);
  assert.equal(canTransitionTopupStatus('pending', 'rejected'), true);
  assert.equal(canTransitionTopupStatus('approved', 'reversed'), true);
  assert.equal(canTransitionTopupStatus('approved', 'pending'), false);
  assert.equal(canTransitionTopupStatus('rejected', 'approved'), false);
  assert.equal(canTransitionTopupStatus('reversed', 'approved'), false);

  assert.equal(isPendingTopupStatus('pending'), true);
  assert.equal(isPendingTopupStatus('verification_pending'), true);
  assert.equal(isPendingTopupStatus('approved'), false);

  assert.equal(isCreditedTopupStatus('approved'), true);
  assert.equal(isCreditedTopupStatus('success'), true);
  assert.equal(isCreditedTopupStatus('reversed'), false);
});

test('UPI ID & payment reference validator distinguishes NPCI 12-digit RRN vs FamPay order IDs', () => {
  assert.equal(isValidUpiId('clutchzone@ybl'), true);
  assert.equal(isValidUpiId('bad upi@ybl'), false);
  assert.equal(isValidUpiId('missinghandle'), false);

  const npci = validatePaymentReference(' 4123 4567 8901 ');
  assert.equal(npci.valid, true);
  assert.equal(npci.kind, 'npci_rrn');
  assert.equal(npci.clean, '412345678901');

  const fampay = validatePaymentReference('fam_order_9912a');
  assert.equal(fampay.valid, true);
  assert.equal(fampay.kind, 'fampay_id');
  assert.equal(fampay.clean, 'FAM_ORDER_9912A');

  const invalid = validatePaymentReference('123');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.kind, 'invalid');

  const links = buildUpiIntentLinks({
    upiId: 'merchant@ybl',
    merchantName: 'CLUTCHZONE',
    amount: 250,
    transactionRef: 'CZ1001',
  });
  assert.ok(links);
  assert.match(links.genericUpi, /^upi:\/\/pay\?/);
  assert.match(links.phonepe, /^phonepe:\/\/pay\?/);
  assert.match(links.gpay, /^tez:\/\/upi\/pay\?/);
  assert.match(links.paytm, /^paytmmp:\/\/pay\?/);
  assert.match(links.genericUpi, /am=250\.00/);
});

test('Razorpay and Cashfree HMAC-SHA256 webhook & checkout verification reject tampered signatures/amounts', () => {
  const secret = 'test_webhook_secret_123';
  const body = JSON.stringify({ event: 'payment.captured', amount: 50000 });

  const rzpSig = crypto.createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(
    verifyGatewayWebhookSignature({
      provider: 'razorpay',
      rawBody: body,
      signature: rzpSig,
      webhookSecret: secret,
    }).valid,
    true
  );

  assert.equal(
    verifyGatewayWebhookSignature({
      provider: 'razorpay',
      rawBody: `${body} `,
      signature: rzpSig,
      webhookSecret: secret,
    }).valid,
    false
  );

  const ts = '1700000000';
  const cfSig = crypto.createHmac('sha256', secret).update(`${ts}${body}`).digest('base64');
  assert.equal(
    verifyGatewayWebhookSignature({
      provider: 'cashfree',
      rawBody: body,
      signature: cfSig,
      webhookSecret: secret,
      timestampHeader: ts,
    }).valid,
    true
  );
  assert.equal(
    verifyGatewayWebhookSignature({
      provider: 'cashfree',
      rawBody: body,
      signature: cfSig,
      webhookSecret: secret,
    }).valid,
    false
  );

  const checkoutSig = crypto
    .createHmac('sha256', secret)
    .update('order_ABC|pay_XYZ')
    .digest('hex');
  assert.equal(
    verifyRazorpayCheckoutSignature({
      orderId: 'order_ABC',
      paymentId: 'pay_XYZ',
      signature: checkoutSig,
      keySecret: secret,
    }),
    true
  );
  assert.equal(
    verifyRazorpayCheckoutSignature({
      orderId: 'order_ABC',
      paymentId: 'pay_TAMPERED',
      signature: checkoutSig,
      keySecret: secret,
    }),
    false
  );

  assert.equal(
    validateGatewaySettlementPayload({
      expectedAmountInr: 100,
      receivedAmountInr: 100,
      currency: 'INR',
      currentStatus: 'pending',
      nextStatus: 'approved',
    }).ok,
    true
  );
  assert.equal(
    validateGatewaySettlementPayload({
      expectedAmountInr: 100,
      receivedAmountInr: 50,
      currency: 'INR',
      currentStatus: 'pending',
      nextStatus: 'approved',
    }).ok,
    false
  );
});

test('Wallet reconciliation detects balance mismatches, duplicate UTRs, missing ledger entries, and negative wallets', () => {
  const ts = fakeTimestamp();
  const healthyWallet: VirtualWallet = {
    userId: 'u1',
    availablePoints: 350,
    earnedPoints: 500,
    spentPoints: 150,
    updatedAt: ts,
  };
  const topupReq: WalletTopupRequest = {
    id: 'utr_412345678901',
    userId: 'u1',
    username: 'pro_player',
    amount: 500,
    utrNumber: '412345678901',
    status: 'approved',
    createdAt: ts,
  };
  const wdrReq: WalletWithdrawalRequest = {
    id: 'wdreq_1',
    userId: 'u1',
    username: 'pro_player',
    amount: 50,
    upiId: 'pro@ybl',
    status: 'approved',
    createdAt: ts,
  };
  const txs: WalletTransaction[] = [
    {
      id: 'topup_utr_412345678901',
      userId: 'u1',
      type: 'deposit',
      amount: 500,
      balanceAfter: 500,
      description: 'Deposit',
      idempotencyKey: 'topup_utr_412345678901',
      createdBy: 'admin1',
      createdAt: ts,
    },
    {
      id: 'entry_trn1_u1',
      userId: 'u1',
      type: 'tournament_entry',
      amount: -100,
      balanceAfter: 400,
      description: 'Entry fee',
      idempotencyKey: 'entry_trn1_u1',
      createdBy: 'u1',
      createdAt: ts,
    },
    {
      id: 'wdr_wdreq_1',
      userId: 'u1',
      type: 'withdrawal',
      amount: -50,
      balanceAfter: 350,
      description: 'Withdrawal',
      idempotencyKey: 'wdr_wdreq_1',
      createdBy: 'admin1',
      createdAt: ts,
    },
  ];

  const healthyReport = runWalletReconciliationAudit({
    wallets: [healthyWallet],
    transactions: txs,
    topupRequests: [topupReq],
    withdrawalRequests: [wdrReq],
  });
  assert.equal(healthyReport.healthy, true);
  assert.equal(healthyReport.anomalies.length, 0);
  assert.equal(healthyReport.balanceMismatches.length, 0);

  // Inject anomalies: tampered balance, duplicate UTR, missing withdrawal ledger, negative wallet
  const badReport = runWalletReconciliationAudit({
    wallets: [
      { ...healthyWallet, availablePoints: 999 },
      { userId: 'u2', availablePoints: -10, earnedPoints: 0, spentPoints: 10, updatedAt: ts },
    ],
    transactions: [
      ...txs.slice(0, 2),
      {
        id: 'topup_orphan',
        userId: 'u2',
        type: 'deposit',
        amount: 200,
        balanceAfter: 200,
        description: 'Orphan deposit',
        idempotencyKey: 'entry_trn1_u1',
        createdBy: 'admin1',
        createdAt: ts,
      },
    ],
    topupRequests: [
      topupReq,
      { ...topupReq, id: 'utr_dup_req', status: 'pending' },
    ],
    withdrawalRequests: [wdrReq],
  });

  assert.equal(badReport.healthy, false);
  assert.ok(badReport.balanceMismatches.length >= 1);
  const kinds = new Set(badReport.anomalies.map((a) => a.kind));
  assert.ok(kinds.has('duplicate_utr'));
  assert.ok(kinds.has('duplicate_idempotency_key'));
  assert.ok(kinds.has('approved_withdrawal_missing_ledger'));
  assert.ok(kinds.has('deposit_without_topup'));
  assert.ok(kinds.has('negative_wallet'));
});

test('Transaction search filtering and CSV export prevent formula injection', () => {
  const ts = fakeTimestamp();
  const list: WalletTransaction[] = [
    {
      id: 'tx_1',
      userId: 'u1',
      type: 'deposit',
      amount: 100,
      balanceAfter: 100,
      paymentReference: '412345678901',
      description: '=CMD|"/C calc"!A0',
      createdBy: 'admin',
      createdAt: ts,
    },
    {
      id: 'tx_2',
      userId: 'u2',
      type: 'refund',
      amount: 50,
      balanceAfter: 150,
      description: 'Tournament cancelled refund',
      createdBy: 'admin',
      createdAt: ts,
    },
  ];

  const filtered = filterWalletTransactions(list, { search: '412345678901', type: 'deposit' });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'tx_1');

  const csv = buildTransactionsCsv(list, { u1: '+hacker', u2: 'clean_player' });
  assert.ok(csv.includes('"\'=CMD|""/C calc""!A0"'));
  assert.ok(csv.includes('"\'+hacker"'));
});

test('Firestore rules and security test specs include payment reversal, notification anti-spoofing, kill rewards, and withdrawal holds', () => {
  assert.equal(DIRTY_DOZEN_CASES.length, 12);
  assert.ok(PAYMENT_SECURITY_CASES.length >= 9);

  const rulesSource = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  assert.ok(rulesSource.includes("'reversal'"));
  assert.ok(rulesSource.includes("'refund'"));
  assert.ok(rulesSource.includes("'rev_' + requestId"));
  assert.ok(rulesSource.includes("'topup_' + requestId"));
  assert.ok(rulesSource.includes("existing().registeredCount == 0 || existing().status in ['cancelled', 'completed']"));
  assert.ok(rulesSource.includes('match /killRewardRequests/{requestId}'));
  assert.ok(rulesSource.includes('incoming().userId != request.auth.uid'));
  assert.ok(rulesSource.includes("'kr_pay_' + requestId"));
  assert.ok(rulesSource.includes("'wdr_res_' + requestId"));
  assert.ok(rulesSource.includes("'wdr_rel_' + requestId"));
  assert.ok(rulesSource.includes('payoutUtr.size() >= 6'));
});

test('Per-kill reward calculation, tournament registration windows, and UPI masking work accurately', () => {
  assert.equal(calculateKillRewardAmount(7, 15), 105);
  assert.equal(calculateKillRewardAmount(-3, 20), 0);
  assert.equal(calculateKillRewardAmount(5, 0), 0);
  assert.equal(buildKillRewardRequestId('m_1', 'p_2'), 'kr_m_1_p_2');

  assert.equal(checkRegistrationWindow('2026-12-01', '2026-12-20', '2026-12-10').allowed, true);
  assert.equal(checkRegistrationWindow('2026-12-15', '2026-12-20', '2026-12-10').allowed, false);
  assert.equal(checkRegistrationWindow('2026-12-01', '2026-12-09', '2026-12-10').allowed, false);

  assert.equal(maskUpiId('clutchplayer@ybl'), 'cl***r@ybl');
  assert.equal(maskUpiId('ab@okaxis'), 'a***@okaxis');

  assert.equal(isActiveWithdrawalStatus('REQUESTED'), true);
  assert.equal(isActiveWithdrawalStatus('PROCESSING'), true);
  assert.equal(isActiveWithdrawalStatus('pending'), true);
  assert.equal(isPaidWithdrawalStatus('PAID'), true);
  assert.equal(isPaidWithdrawalStatus('approved'), true);
  assert.equal(isReleasedWithdrawalStatus('FAILED'), true);
  assert.equal(isReleasedWithdrawalStatus('REJECTED'), true);
  assert.equal(isReleasedWithdrawalStatus('REVERSED'), true);
});

test('Wallet reconciliation validates reserved withdrawals, released payouts, kill rewards, and negative reserve anomalies', () => {
  const ts = fakeTimestamp();
  const wallet: VirtualWallet = {
    userId: 'u1',
    availablePoints: 345,
    reservedPoints: 100,
    earnedPoints: 495,
    spentPoints: 50,
    updatedAt: ts,
  };
  const topup: WalletTopupRequest = {
    id: 'utr_412345678901',
    userId: 'u1',
    username: 'pro_player',
    amount: 420,
    utrNumber: '412345678901',
    status: 'approved',
    createdAt: ts,
  };
  const wdrActive: WalletWithdrawalRequest = {
    id: 'wdreq_active',
    userId: 'u1',
    username: 'pro_player',
    amount: 100,
    upiId: 'pro@ybl',
    fundsReserved: true,
    status: 'REQUESTED',
    createdAt: ts,
  };
  const wdrRejected: WalletWithdrawalRequest = {
    id: 'wdreq_rej',
    userId: 'u1',
    username: 'pro_player',
    amount: 50,
    upiId: 'pro@ybl',
    fundsReserved: true,
    status: 'REJECTED',
    createdAt: ts,
  };
  const txs: WalletTransaction[] = [
    {
      id: 'topup_utr_412345678901',
      userId: 'u1',
      type: 'deposit',
      amount: 420,
      balanceAfter: 420,
      idempotencyKey: 'topup_utr_412345678901',
      description: 'Deposit',
      createdBy: 'admin1',
      createdAt: ts,
    },
    {
      id: 'kr_pay_kr_m1_u1',
      userId: 'u1',
      type: 'reward',
      amount: 75,
      balanceAfter: 495,
      idempotencyKey: 'kr_pay_kr_m1_u1',
      description: 'Kill reward (5 x ₹15)',
      createdBy: 'admin2',
      createdAt: ts,
    },
    {
      id: 'wdr_res_wdreq_active',
      userId: 'u1',
      type: 'withdrawal',
      amount: -100,
      balanceAfter: 395,
      idempotencyKey: 'wdr_res_wdreq_active',
      description: 'Hold',
      createdBy: 'u1',
      createdAt: ts,
    },
    {
      id: 'wdr_res_wdreq_rej',
      userId: 'u1',
      type: 'withdrawal',
      amount: -50,
      balanceAfter: 345,
      idempotencyKey: 'wdr_res_wdreq_rej',
      description: 'Hold 2',
      createdBy: 'u1',
      createdAt: ts,
    },
    {
      id: 'wdr_rel_wdreq_rej',
      userId: 'u1',
      type: 'refund',
      amount: 50,
      balanceAfter: 395,
      idempotencyKey: 'wdr_rel_wdreq_rej',
      description: 'Release rejected hold',
      createdBy: 'admin1',
      createdAt: ts,
    },
    {
      id: 'entry_trn1_u1',
      userId: 'u1',
      type: 'tournament_entry',
      amount: -50,
      balanceAfter: 345,
      idempotencyKey: 'entry_trn1_u1',
      description: 'Tournament Entry',
      createdBy: 'u1',
      createdAt: ts,
    },
  ];

  const okReport = runWalletReconciliationAudit({
    wallets: [wallet],
    transactions: txs,
    topupRequests: [topup],
    withdrawalRequests: [wdrActive, wdrRejected],
  });
  assert.equal(okReport.healthy, true);

  // Detect negative reservedPoints and missing wdr_rel_ refund on rejected reserved withdrawal
  const badReport = runWalletReconciliationAudit({
    wallets: [{ ...wallet, reservedPoints: -25 }],
    transactions: txs.filter((t) => t.id !== 'wdr_rel_wdreq_rej'),
    topupRequests: [topup],
    withdrawalRequests: [wdrActive, wdrRejected],
  });
  assert.equal(badReport.healthy, false);
  const kinds = new Set(badReport.anomalies.map((a) => a.kind));
  assert.ok(kinds.has('negative_wallet'));
  assert.ok(kinds.has('approved_withdrawal_missing_ledger'));
});

