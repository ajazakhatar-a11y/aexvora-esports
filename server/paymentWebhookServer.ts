import express from 'express';
import {
  validateGatewaySettlementPayload,
  verifyGatewayWebhookSignature,
  verifyRazorpayCheckoutSignature,
} from '../src/server/paymentVerifier';

const app = express();
const PORT = Number(process.env.PAYMENT_PORT || 8787);

// Preserve raw body for cryptographic HMAC verification
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  })
);

function getActiveGatewayProvider(): 'manual_upi' | 'razorpay' | 'cashfree' {
  const mode = (process.env.PAYMENT_PROVIDER || 'manual_upi').toLowerCase();
  if (mode === 'razorpay' && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    return 'razorpay';
  }
  if (mode === 'cashfree' && process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY) {
    return 'cashfree';
  }
  return 'manual_upi';
}

function isSmsConfigured(): boolean {
  const smsProvider = (process.env.SMS_PROVIDER || '').toLowerCase();
  if (smsProvider === 'msg91') return Boolean(process.env.MSG91_AUTH_KEY);
  if (smsProvider === 'twilio') {
    return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
  }
  return false;
}

app.get('/api/payments/health', (_req, res) => {
  const activeProvider = getActiveGatewayProvider();
  res.json({
    gatewayConfigured: activeProvider !== 'manual_upi',
    activeProvider,
    smsConfigured: isSmsConfigured(),
    modeLabel:
      activeProvider === 'razorpay'
        ? 'Razorpay Automated UPI Verification'
        : activeProvider === 'cashfree'
          ? 'Cashfree Automated UPI Verification'
          : 'Manual UPI + Bank Ledger Verification',
  });
});

app.post('/api/payments/create-order', (req, res) => {
  const activeProvider = getActiveGatewayProvider();
  if (activeProvider === 'manual_upi') {
    res.status(501).json({
      error:
        'Automated payment gateway keys are not configured. Use Manual UPI QR / Intent submission or configure Razorpay/Cashfree merchant credentials on the server.',
    });
    return;
  }

  const amount = Math.trunc(Number(req.body?.amount));
  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) {
    res.status(400).json({ error: 'Amount must be between 1 and 50000 INR.' });
    return;
  }

  res.status(200).json({
    provider: activeProvider,
    currency: 'INR',
    amountInr: amount,
    status: 'ready_for_provider_order_api',
  });
});

app.post('/api/payments/verify-checkout', (req, res) => {
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!secret) {
    res.status(501).json({ error: 'RAZORPAY_KEY_SECRET is not configured on the server.' });
    return;
  }
  const { orderId, paymentId, signature, expectedAmountInr, receivedAmountInr, currency, currentStatus } =
    req.body || {};

  const sigValid = verifyRazorpayCheckoutSignature({
    orderId: String(orderId || ''),
    paymentId: String(paymentId || ''),
    signature: String(signature || ''),
    keySecret: secret,
  });
  if (!sigValid) {
    res.status(401).json({ valid: false, error: 'Invalid payment signature.' });
    return;
  }

  const settlement = validateGatewaySettlementPayload({
    expectedAmountInr: Number(expectedAmountInr),
    receivedAmountInr: Number(receivedAmountInr),
    currency: String(currency || 'INR'),
    currentStatus: currentStatus || 'verification_pending',
    nextStatus: 'verified',
  });
  if (!settlement.ok) {
    res.status(400).json({ valid: false, error: settlement.error });
    return;
  }

  res.json({ valid: true, status: 'verified' });
});

app.post('/api/payments/webhook/razorpay', (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawBody = (req as express.Request & { rawBody?: string }).rawBody || '';
  const verification = verifyGatewayWebhookSignature({
    provider: 'razorpay',
    rawBody,
    signature,
    webhookSecret: secret,
  });
  if (!verification.valid) {
    res.status(401).json({ received: false, error: verification.reason });
    return;
  }
  res.status(200).json({ received: true, verified: true });
});

app.post('/api/payments/webhook/cashfree', (req, res) => {
  const secret = process.env.CASHFREE_WEBHOOK_SECRET || '';
  const signature = String(req.headers['x-webhook-signature'] || '');
  const timestampHeader = String(req.headers['x-webhook-timestamp'] || '');
  const rawBody = (req as express.Request & { rawBody?: string }).rawBody || '';
  const verification = verifyGatewayWebhookSignature({
    provider: 'cashfree',
    rawBody,
    signature,
    webhookSecret: secret,
    timestampHeader,
  });
  if (!verification.valid) {
    res.status(401).json({ received: false, error: verification.reason });
    return;
  }
  res.status(200).json({ received: true, verified: true });
});

app.post('/api/notifications/admin-sms', (_req, res) => {
  if (!isSmsConfigured()) {
    res.status(501).json({
      sent: false,
      error:
        'Transactional SMS provider (MSG91 / Twilio) is not configured. In-app real-time admin alerts remain active.',
    });
    return;
  }
  res.status(202).json({
    sent: false,
    message: 'SMS provider env detected; wire carrier template ID and recipient before enabling production dispatch.',
  });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CLUTCHZONE Payment Webhook Server listening on port ${PORT}`);
  });
}

export { app };
