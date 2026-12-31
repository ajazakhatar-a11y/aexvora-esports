import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response } from 'express';
import {
  validateGatewaySettlementPayload,
  verifyGatewayWebhookSignature,
  verifyRazorpayCheckoutSignature,
} from '../src/server/paymentVerifier';

type GatewayProvider = 'manual_upi' | 'razorpay' | 'cashfree';

interface TrackedOrder {
  orderId: string;
  receipt: string;
  provider: Exclude<GatewayProvider, 'manual_upi'>;
  amountInr: number;
  baseAmountInr: number;
  feeAmountInr: number;
  currency: 'INR';
  status: 'created' | 'pending' | 'verified' | 'failed';
  paymentId?: string;
  customerId: string;
  createdAt: string;
}

// Note: In-memory replay/order guard prevents duplicate processing within a running process.
// Permanent cross-restart idempotency and automatic Firestore crediting require server-side
// database credentials (e.g. Firebase Admin SDK with IAM roles/datastore.user on a user-owned project).
const trackedOrders = new Map<string, TrackedOrder>();
const processedPaymentIds = new Set<string>();
const processedWebhookIds = new Set<string>();

function hasRazorpayKeys(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function hasCashfreeKeys(): boolean {
  return Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY);
}

function getActiveGatewayProvider(preferred?: string): GatewayProvider {
  const mode = (preferred || process.env.PAYMENT_PROVIDER || 'manual_upi').toLowerCase();
  if (mode === 'razorpay' && hasRazorpayKeys()) {
    return 'razorpay';
  }
  if (mode === 'cashfree' && hasCashfreeKeys()) {
    return 'cashfree';
  }
  if (!preferred) {
    if (hasRazorpayKeys()) return 'razorpay';
    if (hasCashfreeKeys()) return 'cashfree';
  }
  return 'manual_upi';
}

function getCashfreeBaseUrl(): string {
  return (process.env.CASHFREE_ENV || 'sandbox').toLowerCase() === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';
}

function isSmsConfigured(): boolean {
  const smsProvider = (process.env.SMS_PROVIDER || '').toLowerCase();
  if (smsProvider === 'msg91') return Boolean(process.env.MSG91_AUTH_KEY);
  if (smsProvider === 'twilio') {
    return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
  }
  return false;
}

function getRawBody(req: Request): string {
  return (req as Request & { rawBody?: string }).rawBody || '';
}

function sanitizeRef(raw: unknown, fallbackPrefix = 'CZ'): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 38);
  if (clean.length >= 6) return clean;
  return `${fallbackPrefix}${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

export function mountPaymentRoutes(app: express.Express): void {
  // Preserve raw body for cryptographic HMAC verification on webhook routes
  app.use(
    '/api',
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    })
  );

  app.get('/api/payments/health', (_req: Request, res: Response) => {
    const razorpayConfigured = hasRazorpayKeys();
    const cashfreeConfigured = hasCashfreeKeys();
    const activeProvider = getActiveGatewayProvider();
    res.json({
      gatewayConfigured: activeProvider !== 'manual_upi',
      activeProvider,
      razorpayConfigured,
      cashfreeConfigured,
      serverAutoCreditEnabled: false,
      smsConfigured: isSmsConfigured(),
      modeLabel:
        activeProvider === 'razorpay'
          ? 'Razorpay Automated UPI Verification'
          : activeProvider === 'cashfree'
            ? 'Cashfree Automated UPI Verification'
            : 'Direct UPI Intent + Bank Statement Verification',
    });
  });

  app.post('/api/payments/create-order', async (req: Request, res: Response) => {
    const preferred =
      typeof req.body?.preferredProvider === 'string' ? req.body.preferredProvider : undefined;
    const activeProvider = getActiveGatewayProvider(preferred);

    if (activeProvider === 'manual_upi') {
      res.status(503).json({
        error:
          'Automated payment gateway credentials are not configured on the server yet. Use Direct UPI Intent to launch your UPI app, or add RAZORPAY_* / CASHFREE_* secrets to enable live gateway orders.',
      });
      return;
    }

    const amountInr = Math.trunc(Number(req.body?.amountInr ?? req.body?.amount));
    const baseAmountInr = Math.trunc(Number(req.body?.baseAmountInr ?? amountInr));
    const feeAmountInr = Math.max(0, Math.trunc(Number(req.body?.feeAmountInr ?? 0)));

    if (
      !Number.isFinite(amountInr) ||
      amountInr < 1 ||
      amountInr > 55500 ||
      !Number.isFinite(baseAmountInr) ||
      baseAmountInr < 1 ||
      baseAmountInr > 50000 ||
      amountInr !== baseAmountInr + feeAmountInr
    ) {
      res.status(400).json({ error: 'Invalid INR amount or fee breakdown.' });
      return;
    }

    const receipt = sanitizeRef(req.body?.orderRef, 'CZ');
    const customerId = sanitizeRef(req.body?.customerId, 'USR');
    const customerName = String(req.body?.customerName || 'CLUTCHZONE Player').trim().slice(0, 60);
    const customerEmail = String(req.body?.customerEmail || 'player@clutchzone.local').trim().slice(0, 100);

    try {
      if (activeProvider === 'razorpay') {
        const keyId = process.env.RAZORPAY_KEY_ID || '';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
        const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountInr * 100,
            currency: 'INR',
            receipt,
            notes: {
              customerId,
              baseAmountInr: String(baseAmountInr),
              feeAmountInr: String(feeAmountInr),
            },
          }),
        });

        const rzpData = (await rzpRes.json()) as {
          id?: string;
          amount?: number;
          currency?: string;
          error?: { description?: string };
        };

        if (!rzpRes.ok || !rzpData.id) {
          res.status(502).json({
            error: rzpData.error?.description || 'Razorpay order creation failed.',
          });
          return;
        }

        const record: TrackedOrder = {
          orderId: rzpData.id,
          receipt,
          provider: 'razorpay',
          amountInr,
          baseAmountInr,
          feeAmountInr,
          currency: 'INR',
          status: 'created',
          customerId,
          createdAt: new Date().toISOString(),
        };
        trackedOrders.set(rzpData.id, record);

        res.status(201).json({
          provider: 'razorpay',
          orderId: rzpData.id,
          receipt,
          currency: 'INR',
          amountInr,
          amountPaise: amountInr * 100,
          keyId,
        });
        return;
      }

      if (activeProvider === 'cashfree') {
        const appId = process.env.CASHFREE_APP_ID || '';
        const secretKey = process.env.CASHFREE_SECRET_KEY || '';
        const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');

        const cfRes = await fetch(`${getCashfreeBaseUrl()}/orders`, {
          method: 'POST',
          headers: {
            'x-client-id': appId,
            'x-client-secret': secretKey,
            'x-api-version': '2023-08-01',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            order_id: receipt,
            order_amount: amountInr,
            order_currency: 'INR',
            customer_details: {
              customer_id: customerId,
              customer_name: customerName,
              customer_email: customerEmail,
              customer_phone: '9999999999',
            },
            order_meta: appUrl
              ? { return_url: `${appUrl}/wallet?order_id={order_id}` }
              : undefined,
          }),
        });

        const cfData = (await cfRes.json()) as {
          order_id?: string;
          payment_session_id?: string;
          message?: string;
        };

        if (!cfRes.ok || !cfData.order_id || !cfData.payment_session_id) {
          res.status(502).json({
            error: cfData.message || 'Cashfree order creation failed.',
          });
          return;
        }

        const record: TrackedOrder = {
          orderId: cfData.order_id,
          receipt,
          provider: 'cashfree',
          amountInr,
          baseAmountInr,
          feeAmountInr,
          currency: 'INR',
          status: 'created',
          customerId,
          createdAt: new Date().toISOString(),
        };
        trackedOrders.set(cfData.order_id, record);

        res.status(201).json({
          provider: 'cashfree',
          orderId: cfData.order_id,
          receipt,
          currency: 'INR',
          amountInr,
          paymentSessionId: cfData.payment_session_id,
        });
        return;
      }
    } catch {
      res.status(502).json({
        error: 'Unable to reach the payment gateway right now. Please try again.',
      });
    }
  });

  app.get('/api/payments/status/:orderId', async (req: Request, res: Response) => {
    const orderId = sanitizeRef(req.params.orderId, '');
    if (!orderId) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const tracked = trackedOrders.get(orderId);
    const provider = tracked?.provider || getActiveGatewayProvider();

    if (provider === 'manual_upi') {
      res.status(503).json({
        error:
          'Automated gateway keys are not configured. Manual UPI payments are verified via bank statement review in Super Admin.',
      });
      return;
    }

    try {
      if (provider === 'razorpay' && hasRazorpayKeys()) {
        const keyId = process.env.RAZORPAY_KEY_ID || '';
        const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
        const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

        const rzpRes = await fetch(
          `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
          { headers: { Authorization: authHeader } }
        );
        if (!rzpRes.ok) {
          res.status(502).json({ error: 'Could not query Razorpay order status.' });
          return;
        }
        const data = (await rzpRes.json()) as {
          items?: Array<{ id: string; status: string; amount: number; currency: string }>;
        };
        const items = data.items || [];
        const captured = items.find((p) => p.status === 'captured');
        const failed = items.length > 0 && items.every((p) => p.status === 'failed');

        if (captured) {
          const paidInr = Math.trunc(captured.amount / 100);
          if (captured.currency.toUpperCase() !== 'INR') {
            res.status(400).json({ error: `Unexpected currency: ${captured.currency}` });
            return;
          }
          if (tracked && paidInr !== tracked.amountInr) {
            res.status(400).json({
              error: `Amount mismatch: expected ₹${tracked.amountInr}, received ₹${paidInr}.`,
            });
            return;
          }
          if (tracked) {
            tracked.status = 'verified';
            tracked.paymentId = captured.id;
          }
          res.json({
            orderId,
            provider: 'razorpay',
            status: 'verified',
            paymentId: captured.id,
            amountInr: paidInr,
            currency: 'INR',
            serverAutoCreditEnabled: false,
            message: 'Payment confirmed by Razorpay server API.',
          });
          return;
        }

        if (failed) {
          if (tracked) tracked.status = 'failed';
          res.json({
            orderId,
            provider: 'razorpay',
            status: 'failed',
            message: 'Payment failed according to Razorpay.',
          });
          return;
        }

        res.json({
          orderId,
          provider: 'razorpay',
          status: 'pending',
          message: 'Payment is still awaiting confirmation from the UPI app/bank.',
        });
        return;
      }

      if (provider === 'cashfree' && hasCashfreeKeys()) {
        const appId = process.env.CASHFREE_APP_ID || '';
        const secretKey = process.env.CASHFREE_SECRET_KEY || '';
        const cfRes = await fetch(
          `${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}/payments`,
          {
            headers: {
              'x-client-id': appId,
              'x-client-secret': secretKey,
              'x-api-version': '2023-08-01',
            },
          }
        );
        if (!cfRes.ok) {
          res.status(502).json({ error: 'Could not query Cashfree order status.' });
          return;
        }
        const payments = (await cfRes.json()) as Array<{
          cf_payment_id?: number | string;
          payment_status?: string;
          payment_amount?: number;
          payment_currency?: string;
        }>;
        const success = payments.find((p) => p.payment_status === 'SUCCESS');
        const allFailed =
          payments.length > 0 && payments.every((p) => p.payment_status === 'FAILED');

        if (success) {
          const paidInr = Math.trunc(Number(success.payment_amount || 0));
          if ((success.payment_currency || '').toUpperCase() !== 'INR') {
            res.status(400).json({ error: 'Unexpected payment currency.' });
            return;
          }
          if (tracked && paidInr !== tracked.amountInr) {
            res.status(400).json({
              error: `Amount mismatch: expected ₹${tracked.amountInr}, received ₹${paidInr}.`,
            });
            return;
          }
          const paymentId = String(success.cf_payment_id || '');
          if (tracked) {
            tracked.status = 'verified';
            tracked.paymentId = paymentId;
          }
          res.json({
            orderId,
            provider: 'cashfree',
            status: 'verified',
            paymentId,
            amountInr: paidInr,
            currency: 'INR',
            serverAutoCreditEnabled: false,
            message: 'Payment confirmed by Cashfree server API.',
          });
          return;
        }

        if (allFailed) {
          if (tracked) tracked.status = 'failed';
          res.json({
            orderId,
            provider: 'cashfree',
            status: 'failed',
            message: 'Payment failed according to Cashfree.',
          });
          return;
        }

        res.json({
          orderId,
          provider: 'cashfree',
          status: 'pending',
          message: 'Payment is still awaiting confirmation from the UPI app/bank.',
        });
        return;
      }

      res.status(503).json({ error: 'Selected payment gateway is not configured.' });
    } catch {
      res.status(502).json({ error: 'Failed to reach payment gateway status API.' });
    }
  });

  app.post('/api/payments/verify-checkout', async (req: Request, res: Response) => {
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    if (!keyId || !keySecret) {
      res.status(503).json({ error: 'RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not configured on the server.' });
      return;
    }

    const { orderId, paymentId, signature, expectedAmountInr, currency, currentStatus } =
      req.body || {};
    const cleanOrderId = String(orderId || '').trim();
    const cleanPaymentId = String(paymentId || '').trim();
    const cleanSignature = String(signature || '').trim();

    if (processedPaymentIds.has(cleanPaymentId)) {
      res.json({ valid: true, duplicate: true, status: 'verified' });
      return;
    }

    const sigValid = verifyRazorpayCheckoutSignature({
      orderId: cleanOrderId,
      paymentId: cleanPaymentId,
      signature: cleanSignature,
      keySecret,
    });
    if (!sigValid) {
      res.status(401).json({ valid: false, error: 'Invalid payment signature.' });
      return;
    }

    try {
      const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
      const paymentRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(cleanPaymentId)}`,
        { headers: { Authorization: authHeader } }
      );
      if (!paymentRes.ok) {
        res.status(502).json({ valid: false, error: 'Could not verify payment with Razorpay API.' });
        return;
      }
      const payment = (await paymentRes.json()) as {
        id: string;
        order_id: string;
        status: string;
        amount: number;
        currency: string;
      };
      if (payment.order_id !== cleanOrderId || payment.status !== 'captured') {
        res.status(400).json({
          valid: false,
          error: `Payment is not captured for this order (status: ${payment.status}).`,
        });
        return;
      }

      const tracked = trackedOrders.get(cleanOrderId);
      const expected = tracked?.amountInr ?? Number(expectedAmountInr);
      const received = Math.trunc(payment.amount / 100);
      const settlement = validateGatewaySettlementPayload({
        expectedAmountInr: expected,
        receivedAmountInr: received,
        currency: String(payment.currency || currency || 'INR'),
        currentStatus: currentStatus || 'verification_pending',
        nextStatus: 'verified',
      });
      if (!settlement.ok) {
        res.status(400).json({ valid: false, error: settlement.error });
        return;
      }

      processedPaymentIds.add(cleanPaymentId);
      if (tracked) {
        tracked.status = 'verified';
        tracked.paymentId = cleanPaymentId;
      }
      res.json({
        valid: true,
        duplicate: false,
        status: 'verified',
        orderId: cleanOrderId,
        paymentId: cleanPaymentId,
        amountInr: received,
        currency: 'INR',
      });
    } catch {
      res.status(502).json({ valid: false, error: 'Razorpay verification request failed.' });
    }
  });

  app.post('/api/payments/webhook/razorpay', (req: Request, res: Response) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = getRawBody(req);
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

    const eventId = String(req.headers['x-razorpay-event-id'] || '');
    if (eventId && processedWebhookIds.has(`rzp:${eventId}`)) {
      res.status(200).json({ received: true, verified: true, duplicate: true });
      return;
    }
    if (eventId) processedWebhookIds.add(`rzp:${eventId}`);

    const entity = req.body?.payload?.payment?.entity as
      | { id?: string; order_id?: string; status?: string; amount?: number; currency?: string }
      | undefined;

    if (entity?.currency && entity.currency.toUpperCase() !== 'INR') {
      res.status(400).json({ received: false, error: 'Only INR currency is supported.' });
      return;
    }
    if (entity?.order_id && entity?.status === 'captured') {
      const tracked = trackedOrders.get(entity.order_id);
      const amountInr = Math.trunc(Number(entity.amount || 0) / 100);
      if (tracked && tracked.amountInr === amountInr) {
        tracked.status = 'verified';
        tracked.paymentId = entity.id;
      }
      if (entity.id) processedPaymentIds.add(entity.id);
    } else if (entity?.order_id && entity?.status === 'failed') {
      const tracked = trackedOrders.get(entity.order_id);
      if (tracked && tracked.status !== 'verified') {
        tracked.status = 'failed';
      }
    }

    res.status(200).json({
      received: true,
      verified: true,
      duplicate: false,
      serverAutoCreditEnabled: false,
    });
  });

  app.post('/api/payments/webhook/cashfree', (req: Request, res: Response) => {
    const secret = process.env.CASHFREE_WEBHOOK_SECRET || '';
    const signature = String(req.headers['x-webhook-signature'] || '');
    const timestampHeader = String(req.headers['x-webhook-timestamp'] || '');
    const rawBody = getRawBody(req);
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

    const order = req.body?.data?.order as { order_id?: string; order_amount?: number; order_currency?: string } | undefined;
    const payment = req.body?.data?.payment as
      | { cf_payment_id?: number | string; payment_status?: string; payment_amount?: number }
      | undefined;

    const eventKey = `${order?.order_id || ''}:${payment?.cf_payment_id || ''}:${payment?.payment_status || ''}`;
    if (order?.order_id && processedWebhookIds.has(`cf:${eventKey}`)) {
      res.status(200).json({ received: true, verified: true, duplicate: true });
      return;
    }
    if (order?.order_id) processedWebhookIds.add(`cf:${eventKey}`);

    if (order?.order_currency && order.order_currency.toUpperCase() !== 'INR') {
      res.status(400).json({ received: false, error: 'Only INR currency is supported.' });
      return;
    }
    if (order?.order_id && payment?.payment_status === 'SUCCESS') {
      const tracked = trackedOrders.get(order.order_id);
      const amountInr = Math.trunc(Number(payment.payment_amount || order.order_amount || 0));
      if (tracked && tracked.amountInr === amountInr) {
        tracked.status = 'verified';
        tracked.paymentId = String(payment.cf_payment_id || '');
      }
      if (payment.cf_payment_id) processedPaymentIds.add(String(payment.cf_payment_id));
    } else if (order?.order_id && payment?.payment_status === 'FAILED') {
      const tracked = trackedOrders.get(order.order_id);
      if (tracked && tracked.status !== 'verified') {
        tracked.status = 'failed';
      }
    }

    res.status(200).json({
      received: true,
      verified: true,
      duplicate: false,
      serverAutoCreditEnabled: false,
    });
  });

  app.post('/api/notifications/admin-sms', (_req: Request, res: Response) => {
    if (!isSmsConfigured()) {
      res.status(503).json({
        sent: false,
        error:
          'Transactional SMS provider (MSG91 / Twilio) is not configured. In-app real-time admin alerts remain active.',
      });
      return;
    }
    res.status(202).json({
      sent: false,
      message:
        'SMS provider env detected; wire carrier template ID and recipient before enabling production dispatch.',
    });
  });
}

export function createStandalonePaymentApp(): express.Express {
  const app = express();
  mountPaymentRoutes(app);
  return app;
}

const app = createStandalonePaymentApp();

const isDirectExecution = (() => {
  try {
    const currentFile = fileURLToPath(import.meta.url);
    return process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile);
  } catch {
    return false;
  }
})();

if (isDirectExecution && process.env.NODE_ENV !== 'test') {
  const PORT = Number(process.env.PAYMENT_PORT || 8787);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CLUTCHZONE Payment Webhook Server listening on port ${PORT}`);
  });
}

export { app };
