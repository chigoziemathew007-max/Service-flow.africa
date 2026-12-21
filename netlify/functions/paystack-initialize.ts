import crypto from 'crypto';

const SERVER_PLANS: Record<string, { amountNgn: number; amountKobo: number; periodDays: number }> = {
  starter: { amountNgn: 9900, amountKobo: 990000, periodDays: 30 },
  professional: { amountNgn: 19900, amountKobo: 1990000, periodDays: 30 },
  business: { amountNgn: 39900, amountKobo: 3990000, periodDays: 30 },
  founding: { amountNgn: 25000, amountKobo: 2500000, periodDays: 90 },
};

export const handler = async (event: { httpMethod: string; body: string | null }) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY || '';
  if (!secretKey.startsWith('sk_')) {
    return {
      statusCode: 503,
      body: JSON.stringify({
        error: 'PAYSTACK_SECRET_KEY is not configured in Netlify environment variables.',
        code: 'PAYSTACK_NOT_CONFIGURED',
      }),
    };
  }

  try {
    const { email, planId, businessId, ownerId, callbackUrl } = JSON.parse(event.body || '{}');
    const plan = SERVER_PLANS[planId];
    if (!plan || typeof email !== 'string' || !email.includes('@') || !businessId || !ownerId) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid checkout parameters.' }) };
    }

    const reference = `SFA-${String(planId).toUpperCase()}-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const safeCallback =
      typeof callbackUrl === 'string' && /^https?:\/\//.test(callbackUrl)
        ? callbackUrl
        : `${process.env.APP_URL || ''}/dashboard?billing=verify&ref=${reference}`;

    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        amount: plan.amountKobo,
        currency: 'NGN',
        reference,
        callback_url: safeCallback,
        metadata: { businessId, ownerId, planId, periodDays: plan.periodDays },
      }),
    });

    const data = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string; reference?: string };
    };

    if (!res.ok || !data.status || !data.data?.authorization_url) {
      return { statusCode: 502, body: JSON.stringify({ error: data.message || 'Paystack initialize failed.' }) };
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authorizationUrl: data.data.authorization_url,
        accessCode: data.data.access_code,
        reference: data.data.reference || reference,
        amountNgn: plan.amountNgn,
        amountKobo: plan.amountKobo,
        currency: 'NGN',
      }),
    };
  } catch {
    return { statusCode: 500, body: JSON.stringify({ error: 'Server error initializing payment.' }) };
  }
};
