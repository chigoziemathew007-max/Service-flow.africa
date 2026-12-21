import crypto from 'crypto';

/**
 * Netlify Paystack Webhook Handler
 * Validates x-paystack-signature (HMAC SHA-512) before recognizing lifecycle events:
 * - charge.success
 * - invoice.payment_failed
 * - subscription.disable
 * - subscription.not_renew
 *
 * Production Firestore Wiring (standalone Netlify only):
 * Firebase projectId is already defined in firebase-applet-config.json (gen-lang-client-0281858119).
 * Once FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY are set in standalone Netlify
 * environment variables and `firebase-admin` is installed, process each event atomically:
 * - charge.success: idempotently verify reference/amountKobo/currency, mark
 *   subscriptions/{ref} verifiedByServer: true, set businesses/{id} active & extend
 *   subscriptionExpiresAt, and credit 15% eligible affiliate commission.
 * - invoice.payment_failed: set businesses/{id}.subscriptionStatus = 'past_due' and
 *   graceEndsAt = now + 3 days.
 * - subscription.disable / subscription.not_renew: set cancelAtPeriodEnd = true.
 */
const HANDLED_EVENTS = new Set([
  'charge.success',
  'invoice.payment_failed',
  'subscription.disable',
  'subscription.not_renew',
]);

export const handler = async (event: {
  httpMethod: string;
  headers: Record<string, string | undefined>;
  body: string | null;
}) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY || '';
  if (!secretKey.startsWith('sk_')) {
    return { statusCode: 503, body: JSON.stringify({ error: 'PAYSTACK_SECRET_KEY not configured.' }) };
  }

  const signature = event.headers['x-paystack-signature'] || event.headers['X-Paystack-Signature'];
  const rawBody = event.body || '';

  if (!signature || !rawBody) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Missing Paystack signature.' }) };
  }

  const computed = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
  if (
    signature.length !== computed.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(computed))
  ) {
    return { statusCode: 401, body: JSON.stringify({ error: 'Invalid Paystack signature.' }) };
  }

  let payload: { event?: string; data?: { reference?: string; currency?: string; amount?: number; subscription_code?: string } };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: 'Malformed JSON payload.' }) };
  }

  const eventType = String(payload?.event || 'unknown');
  const tx = payload?.data;
  const recognized = HANDLED_EVENTS.has(eventType);

  let recommendedAction = 'ignore';
  if (eventType === 'charge.success') recommendedAction = 'activate_or_renew_subscription';
  else if (eventType === 'invoice.payment_failed') recommendedAction = 'enter_3_day_grace_period';
  else if (eventType === 'subscription.disable' || eventType === 'subscription.not_renew') {
    recommendedAction = 'mark_cancel_at_period_end';
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      received: true,
      event: eventType,
      recognized,
      recommendedAction,
      reference: tx?.reference || tx?.subscription_code || null,
      standaloneWebhookAdminReady: Boolean(
        process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
      ),
    }),
  };
};
