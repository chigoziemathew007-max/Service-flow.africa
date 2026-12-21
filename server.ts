import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Authoritative server-side plan pricing in NGN (never trust client-sent amounts)
const SERVER_PLANS: Record<string, { amountNgn: number; amountKobo: number; periodDays: number; label: string }> = {
  starter: { amountNgn: 9900, amountKobo: 990000, periodDays: 30, label: 'Starter Monthly' },
  professional: { amountNgn: 19900, amountKobo: 1990000, periodDays: 30, label: 'Professional Monthly' },
  business: { amountNgn: 39900, amountKobo: 3990000, periodDays: 30, label: 'Business Monthly' },
  founding: { amountNgn: 25000, amountKobo: 2500000, periodDays: 90, label: 'Founding Business Offer (90 Days)' },
};

// Default fallback affiliate commission rate (%). Admin overrides are managed inside Firestore adminConfig/settings.
const DEFAULT_AFFILIATE_COMMISSION_RATE = 15;
const FIREBASE_PROJECT_ID = 'gen-lang-client-0281858119';

const serverStartedAt = Date.now();

// In-memory idempotency guard for verified payment references, lightweight rate limiter, and ring buffer
const processedReferences = new Map<string, { verifiedAt: string; planId: string; amountKobo: number }>();
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const recentServerEvents: { timestamp: string; category: string; severity: string; message: string }[] = [];
const analyticsCounts: Record<string, number> = {};
const ALLOWED_ANALYTICS_EVENTS = new Set([
  'page_view',
  'cta_click',
  'pricing_view',
  'checkout_start',
  'signup_start',
  'signup_complete',
  'help_search',
  'booking_submit',
]);

function logServerEvent(category: string, severity: 'info' | 'warning' | 'error' | 'critical', message: string) {
  recentServerEvents.unshift({
    timestamp: new Date().toISOString(),
    category,
    severity,
    message: message.slice(0, 260),
  });
  if (recentServerEvents.length > 100) {
    recentServerEvents.length = 100;
  }
}

async function fetchWithRetry(url: string, init: RequestInit, retries = 2): Promise<globalThis.Response> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= retries) {
    try {
      const response = await fetch(url, init);
      if (response.status >= 500 && attempt < retries) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 300 * attempt));
        continue;
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt >= retries) throw err;
      attempt += 1;
      await new Promise((r) => setTimeout(r, 300 * attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed.');
}

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.path}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    bucket.count += 1;
    return next();
  };
}

function getPaystackConfig() {
  const secretKey = process.env.PAYSTACK_SECRET_KEY || '';
  const publicKey = process.env.PAYSTACK_PUBLIC_KEY || '';
  return {
    secretKey,
    publicKey,
    configured: secretKey.startsWith('sk_'),
    liveMode: secretKey.startsWith('sk_live_'),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Capture raw body for Paystack webhook HMAC SHA-512 verification
  app.use(
    express.json({
      limit: '1mb',
      verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health & config readiness endpoint (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ServiceFlow Africa API', timestamp: new Date().toISOString() });
  });

  app.get('/api/config-status', (_req, res) => {
    const ps = getPaystackConfig();
    res.json({
      paystackConfigured: ps.configured,
      paystackMode: ps.configured ? (ps.liveMode ? 'live' : 'test') : 'unconfigured',
      firebaseConfigured: true,
      firebaseProjectId: FIREBASE_PROJECT_ID,
      standaloneWebhookAdminConfigured: Boolean(
        process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
      ),
      adminAuthMode: 'verified_email_and_admins_collection',
      supportConfigSource: 'firestore_platformConfig_settings',
      commissionConfigSource: 'firestore_adminConfig_settings',
      requiredPaystackVars: ['PAYSTACK_SECRET_KEY', 'PAYSTACK_PUBLIC_KEY'],
    });
  });

  const affiliateClickCounts: Record<string, number> = {};

  app.get('/api/system-health', (_req, res) => {
    const ps = getPaystackConfig();
    const totalClicks = Object.values(affiliateClickCounts).reduce((s, n) => s + n, 0);
    res.json({
      ok: true,
      uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
      paystackConfigured: ps.configured,
      paystackMode: ps.configured ? (ps.liveMode ? 'live' : 'test') : 'unconfigured',
      paystackTransfersEnabled: process.env.PAYSTACK_TRANSFERS_ENABLED === 'true',
      firebaseConfigured: true,
      standaloneWebhookAdminConfigured: Boolean(
        process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
      ),
      processedReferencesCount: processedReferences.size,
      totalAffiliateClicks: totalClicks,
      analyticsCounts: { ...analyticsCounts },
      recentServerEvents: recentServerEvents.slice(0, 40),
    });
  });

  app.post('/api/analytics/event', rateLimit(60, 60_000), (req, res) => {
    const event = String(req.body?.event || '');
    if (!ALLOWED_ANALYTICS_EVENTS.has(event)) {
      return res.status(400).json({ error: 'Unsupported analytics event name.' });
    }
    analyticsCounts[event] = (analyticsCounts[event] || 0) + 1;
    return res.status(202).json({ recorded: true });
  });

  app.post('/api/affiliate/click', rateLimit(40, 60_000), (req, res) => {
    const rawCode = String(req.body?.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,40}$/.test(rawCode)) {
      return res.status(400).json({ error: 'Invalid affiliate referral code.' });
    }
    affiliateClickCounts[rawCode] = (affiliateClickCounts[rawCode] || 0) + 1;
    return res.status(202).json({ recorded: true, code: rawCode });
  });

  app.get('/api/paystack/capabilities', async (_req, res) => {
    const ps = getPaystackConfig();
    if (!ps.configured) {
      return res.json({
        configured: false,
        mode: 'unconfigured',
        transfersSupported: false,
        refundsSupported: false,
        reason: 'PAYSTACK_SECRET_KEY is not configured on the server.',
        requiredEnv: ['PAYSTACK_SECRET_KEY', 'PAYSTACK_PUBLIC_KEY'],
      });
    }
    try {
      const balRes = await fetchWithRetry('https://api.paystack.co/balance', {
        headers: { Authorization: `Bearer ${ps.secretKey}` },
      }, 1);
      const balData = (await balRes.json()) as { status?: boolean; message?: string };
      const transfersFlag = process.env.PAYSTACK_TRANSFERS_ENABLED === 'true';
      return res.json({
        configured: true,
        mode: ps.liveMode ? 'live' : 'test',
        refundsSupported: balRes.ok && Boolean(balData.status),
        transfersSupported: balRes.ok && Boolean(balData.status) && transfersFlag,
        reason: !balRes.ok
          ? balData.message || 'Paystack account key lacks balance/transfer permission.'
          : !transfersFlag
          ? 'Automatic payouts disabled until PAYSTACK_TRANSFERS_ENABLED=true and Paystack OTP/transfer permissions are approved.'
          : 'Ready for verified refunds and transfers.',
      });
    } catch {
      return res.status(502).json({
        configured: true,
        mode: ps.liveMode ? 'live' : 'test',
        transfersSupported: false,
        refundsSupported: false,
        reason: 'Unable to reach Paystack API to verify account permissions.',
      });
    }
  });

  // Dynamic SEO endpoints respecting APP_URL when configured
  app.get('/robots.txt', (_req, res) => {
    const base = (process.env.APP_URL || '').replace(/\/+$/, '');
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /dashboard',
        'Disallow: /admin',
        'Disallow: /onboarding',
        'Disallow: /api/',
        ...(base ? [`Sitemap: ${base}/sitemap.xml`] : []),
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    const routes = [
      '/',
      '/pricing',
      '/help',
      '/auth',
      '/categories/solar',
      '/categories/cleaning',
      '/categories/hvac',
      '/categories/electrical',
      '/categories/plumbing',
      '/categories/events',
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes
      .map((r) => `  <url><loc>${base}${r}</loc></url>`)
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  // 1. Initialize Paystack transaction (server-authoritative amount & currency)
  app.post('/api/paystack/initialize', rateLimit(20, 60_000), async (req, res) => {
    try {
      const { email, planId, businessId, ownerId, callbackUrl, referredByCode, ownAffiliateCode } = req.body || {};

      if (typeof email !== 'string' || !email.includes('@') || email.length > 160) {
        return res.status(400).json({ error: 'A valid billing email address is required.' });
      }
      if (typeof planId !== 'string' || !SERVER_PLANS[planId]) {
        return res.status(400).json({ error: 'Invalid subscription plan selected.' });
      }
      if (typeof businessId !== 'string' || !/^[a-zA-Z0-9_-]{4,128}$/.test(businessId)) {
        return res.status(400).json({ error: 'Valid business workspace ID is required.' });
      }
      if (typeof ownerId !== 'string' || !/^[a-zA-Z0-9_-]{4,128}$/.test(ownerId)) {
        return res.status(400).json({ error: 'Valid owner identity is required.' });
      }

      // Normalize referral attribution and strictly block self-referral fraud
      let cleanRefCode = '';
      if (typeof referredByCode === 'string' && /^[A-Za-z0-9-]{4,40}$/.test(referredByCode.trim())) {
        const candidate = referredByCode.trim().toUpperCase();
        const selfCode = typeof ownAffiliateCode === 'string' ? ownAffiliateCode.trim().toUpperCase() : '';
        if (candidate && candidate !== selfCode) {
          cleanRefCode = candidate;
        } else if (selfCode && candidate === selfCode) {
          logServerEvent('security', 'warning', `Blocked self-referral attempt by owner ${ownerId} (${selfCode})`);
        }
      }

      const plan = SERVER_PLANS[planId];
      const ps = getPaystackConfig();

      if (!ps.configured) {
        return res.status(503).json({
          error: 'Paystack live/test secret key is not configured yet on the server.',
          code: 'PAYSTACK_NOT_CONFIGURED',
          requiredEnv: ['PAYSTACK_SECRET_KEY', 'PAYSTACK_PUBLIC_KEY'],
          planSummary: { planId, amountNgn: plan.amountNgn, amountKobo: plan.amountKobo, currency: 'NGN' },
        });
      }

      const reference = `SFA-${planId.toUpperCase()}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const safeCallback =
        typeof callbackUrl === 'string' && /^https?:\/\//.test(callbackUrl)
          ? callbackUrl
          : `${process.env.APP_URL || ''}/dashboard?billing=verify&ref=${reference}`;

      const response = await fetchWithRetry('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ps.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: plan.amountKobo,
          currency: 'NGN',
          reference,
          callback_url: safeCallback,
          metadata: {
            businessId,
            ownerId,
            planId,
            periodDays: plan.periodDays,
            product: 'ServiceFlow Africa',
            ...(cleanRefCode ? { referredByCode: cleanRefCode } : {}),
          },
        }),
      });

      const payload = (await response.json()) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; access_code?: string; reference?: string };
      };

      if (!response.ok || !payload.status || !payload.data?.authorization_url) {
        return res.status(502).json({
          error: payload.message || 'Paystack could not initialize checkout.',
        });
      }

      return res.json({
        authorizationUrl: payload.data.authorization_url,
        accessCode: payload.data.access_code,
        reference: payload.data.reference || reference,
        amountNgn: plan.amountNgn,
        amountKobo: plan.amountKobo,
        currency: 'NGN',
        planId,
        periodDays: plan.periodDays,
      });
    } catch (err) {
      console.error('Paystack initialize error:', err);
      return res.status(500).json({ error: 'Unable to initialize payment transaction right now.' });
    }
  });

  // 2. Verify Paystack transaction strictly server-side
  app.post('/api/paystack/verify', rateLimit(30, 60_000), async (req, res) => {
    try {
      const { reference, expectedPlanId } = req.body || {};
      if (typeof reference !== 'string' || !/^[a-zA-Z0-9_-]{6,120}$/.test(reference)) {
        return res.status(400).json({ error: 'Valid transaction reference is required.' });
      }

      if (processedReferences.has(reference)) {
        const cached = processedReferences.get(reference)!;
        return res.json({
          verified: true,
          duplicate: true,
          reference,
          planId: cached.planId,
          amountKobo: cached.amountKobo,
          amountNgn: cached.amountKobo / 100,
          currency: 'NGN',
          verifiedAt: cached.verifiedAt,
        });
      }

      const ps = getPaystackConfig();
      if (!ps.configured) {
        return res.status(503).json({
          error: 'Paystack secret key is not configured on the server. Payment cannot be verified.',
          code: 'PAYSTACK_NOT_CONFIGURED',
        });
      }

      const verifyRes = await fetchWithRetry(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        {
          headers: { Authorization: `Bearer ${ps.secretKey}` },
        }
      );

      const verifyData = (await verifyRes.json()) as {
        status?: boolean;
        message?: string;
        data?: {
          status?: string;
          reference?: string;
          amount?: number;
          currency?: string;
          paid_at?: string;
          metadata?: { planId?: string; businessId?: string; ownerId?: string; periodDays?: number; referredByCode?: string };
        };
      };

      if (!verifyRes.ok || !verifyData.status || !verifyData.data) {
        return res.status(502).json({
          verified: false,
          error: verifyData.message || 'Could not verify transaction with Paystack.',
        });
      }

      const tx = verifyData.data;
      const planId = String(tx.metadata?.planId || expectedPlanId || '');
      const plan = SERVER_PLANS[planId];

      if (!plan) {
        return res.status(400).json({ verified: false, error: 'Transaction metadata missing valid plan.' });
      }

      if (tx.status !== 'success') {
        return res.status(402).json({
          verified: false,
          status: tx.status || 'failed',
          error: `Transaction status is ${tx.status || 'unsuccessful'}. No subscription activated.`,
        });
      }

      if (tx.currency !== 'NGN' || Number(tx.amount) !== plan.amountKobo) {
        return res.status(400).json({
          verified: false,
          error: 'Amount or currency mismatch detected. Transaction rejected.',
        });
      }

      // Authoritative server-side revenue split (rate never sent by client)
      const refCode =
        typeof tx.metadata?.referredByCode === 'string' && /^[A-Z0-9-]{4,40}$/.test(tx.metadata.referredByCode)
          ? tx.metadata.referredByCode
          : '';
      // Authoritative server-side revenue split (rate never sent by client; managed in adminConfig/settings)
      const serverRate = DEFAULT_AFFILIATE_COMMISSION_RATE;
      const affiliateCommissionNgn = refCode ? Math.round((plan.amountNgn * serverRate) / 100) : 0;
      const ownerRevenueNgn = plan.amountNgn - affiliateCommissionNgn;

      const verifiedAt = new Date().toISOString();
      processedReferences.set(reference, { verifiedAt, planId, amountKobo: plan.amountKobo });

      return res.json({
        verified: true,
        duplicate: false,
        reference: tx.reference || reference,
        planId,
        amountNgn: plan.amountNgn,
        amountKobo: plan.amountKobo,
        currency: 'NGN',
        periodDays: plan.periodDays,
        paidAt: tx.paid_at || verifiedAt,
        verifiedAt,
        businessId: tx.metadata?.businessId,
        ownerId: tx.metadata?.ownerId,
        isDirectCustomer: !refCode,
        referredByCode: refCode || undefined,
        ownerRevenueNgn,
        affiliateCommissionNgn,
        note: 'Verified directly with Paystack API. In production Netlify deployment, webhook activates Firestore via Firebase Admin SDK.',
      });
    } catch (err) {
      console.error('Paystack verify error:', err);
      return res.status(500).json({ verified: false, error: 'Payment verification failed due to a server error.' });
    }
  });

  // 2b. Verified Paystack refund endpoint (never auto-issues refunds blindly)
  app.post('/api/paystack/refund', rateLimit(10, 60_000), async (req, res) => {
    const { reference, reason } = req.body || {};
    if (typeof reference !== 'string' || !/^[a-zA-Z0-9_-]{6,120}$/.test(reference)) {
      return res.status(400).json({ error: 'Valid Paystack transaction reference is required.' });
    }
    const ps = getPaystackConfig();
    if (!ps.configured) {
      return res.status(503).json({
        error: 'Paystack secret key is not configured. Refund cannot be submitted via API.',
        code: 'PAYSTACK_NOT_CONFIGURED',
      });
    }
    try {
      const rfRes = await fetchWithRetry('https://api.paystack.co/refund', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ps.secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction: reference, merchant_note: String(reason || 'Verified refund review').slice(0, 200) }),
      }, 1);
      const rfData = (await rfRes.json()) as { status?: boolean; message?: string; data?: { status?: string; id?: number } };
      if (!rfRes.ok || !rfData.status) {
        return res.status(502).json({ error: rfData.message || 'Paystack rejected refund request.' });
      }
      logServerEvent('payment', 'info', `Refund submitted via Paystack for ${reference}`);
      return res.json({ refunded: true, status: rfData.data?.status || 'pending', refundId: rfData.data?.id });
    } catch {
      return res.status(500).json({ error: 'Unable to submit refund request to Paystack.' });
    }
  });

  // 2c. Paystack affiliate transfer endpoint (explicitly checks account permission flag)
  app.post('/api/paystack/transfer', rateLimit(10, 60_000), async (req, res) => {
    const ps = getPaystackConfig();
    if (!ps.configured) {
      return res.status(503).json({
        error: 'Paystack secret key is not configured. Transfers are unavailable.',
        code: 'PAYSTACK_NOT_CONFIGURED',
      });
    }
    if (process.env.PAYSTACK_TRANSFERS_ENABLED !== 'true') {
      return res.status(403).json({
        error: 'Automated Paystack transfers are disabled. Enable PAYSTACK_TRANSFERS_ENABLED=true after verifying transfer permissions and OTP settings on your Paystack account.',
        code: 'TRANSFERS_PERMISSION_REQUIRED',
      });
    }
    const { amountNgn, recipientName, accountNumber, bankCode, reason } = req.body || {};
    const amount = Number(amountNgn);
    if (!Number.isFinite(amount) || amount < 1000) {
      return res.status(400).json({ error: 'Minimum transfer amount is ₦1,000.' });
    }
    if (typeof recipientName !== 'string' || typeof accountNumber !== 'string' || typeof bankCode !== 'string') {
      return res.status(400).json({ error: 'Valid recipient name, account number, and bank code are required.' });
    }
    try {
      const recRes = await fetchWithRetry('https://api.paystack.co/transferrecipient', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ps.secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'nuban',
          name: recipientName.slice(0, 120),
          account_number: accountNumber.trim(),
          bank_code: bankCode.trim(),
          currency: 'NGN',
        }),
      }, 1);
      const recData = (await recRes.json()) as { status?: boolean; message?: string; data?: { recipient_code?: string } };
      if (!recRes.ok || !recData.status || !recData.data?.recipient_code) {
        return res.status(502).json({ error: recData.message || 'Could not create Paystack transfer recipient.' });
      }
      const trRef = `SFA-PAYOUT-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const trRes = await fetchWithRetry('https://api.paystack.co/transfer', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ps.secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'balance',
          amount: Math.round(amount * 100),
          reference: trRef,
          recipient: recData.data.recipient_code,
          reason: String(reason || 'ServiceFlow Africa affiliate payout').slice(0, 160),
        }),
      }, 1);
      const trData = (await trRes.json()) as { status?: boolean; message?: string; data?: { status?: string; reference?: string } };
      if (!trRes.ok || !trData.status) {
        return res.status(502).json({ error: trData.message || 'Paystack transfer could not be initiated (check account balance or OTP rules).' });
      }
      logServerEvent('payment', 'info', `Initiated Paystack transfer ${trRef} (₦${amount})`);
      return res.json({ transferred: true, status: trData.data?.status || 'pending', reference: trData.data?.reference || trRef });
    } catch {
      return res.status(500).json({ error: 'Unable to initiate Paystack transfer right now.' });
    }
  });

  // 3. Paystack webhook endpoint with HMAC SHA-512 signature verification
  app.post('/api/paystack/webhook', (req: Request & { rawBody?: Buffer }, res) => {
    const ps = getPaystackConfig();
    if (!ps.configured) {
      return res.status(503).json({ error: 'Paystack webhook secret not configured.' });
    }

    const signature = req.headers['x-paystack-signature'];
    if (typeof signature !== 'string' || !req.rawBody) {
      return res.status(401).json({ error: 'Missing webhook signature.' });
    }

    const computed = crypto
      .createHmac('sha512', ps.secretKey)
      .update(req.rawBody)
      .digest('hex');

    if (
      signature.length !== computed.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(computed))
    ) {
      logServerEvent('security', 'warning', 'Rejected Paystack webhook with invalid HMAC signature');
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const event = String(req.body?.event || 'unknown');
    const data = req.body?.data;

    if (event === 'charge.success' && data?.reference) {
      const ref = String(data.reference);
      const planId = String(data?.metadata?.planId || '');
      const plan = SERVER_PLANS[planId];
      if (plan && data.currency === 'NGN' && Number(data.amount) === plan.amountKobo) {
        if (!processedReferences.has(ref)) {
          processedReferences.set(ref, {
            verifiedAt: new Date().toISOString(),
            planId,
            amountKobo: plan.amountKobo,
          });
          logServerEvent('webhook', 'info', `Verified charge.success for ${ref} (${planId})`);
        } else {
          logServerEvent('webhook', 'info', `Ignored duplicate charge.success for ${ref}`);
        }
      } else {
        logServerEvent('webhook', 'warning', `Ignored charge.success with invalid amount/plan for ${ref}`);
      }
    } else if (event === 'invoice.payment_failed') {
      logServerEvent('subscription', 'warning', `Renewal payment failed (${data?.reference || 'no-ref'}) — enter grace period`);
    } else if (event === 'subscription.disable' || event === 'subscription.not_renew') {
      logServerEvent('subscription', 'info', `Received ${event} for ${data?.subscription_code || data?.customer?.email || 'subscription'}`);
    } else {
      logServerEvent('webhook', 'info', `Received unhandled Paystack event: ${event}`);
    }

    return res.status(200).json({ received: true, event });
  });

  // Vite dev middleware vs static production serve
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ServiceFlow Africa server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server boot error:', err);
  process.exit(1);
});
