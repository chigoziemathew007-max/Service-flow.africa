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
      body: JSON.stringify({ error: 'PAYSTACK_SECRET_KEY is not configured in Netlify environment variables.' }),
    };
  }

  try {
    const { reference, expectedPlanId } = JSON.parse(event.body || '{}');
    if (typeof reference !== 'string' || !/^[a-zA-Z0-9_-]{6,120}$/.test(reference)) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid transaction reference.' }) };
    }

    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });

    const data = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        status?: string;
        reference?: string;
        amount?: number;
        currency?: string;
        paid_at?: string;
        metadata?: { planId?: string; businessId?: string; ownerId?: string };
      };
    };

    const tx = data.data;
    const planId = String(tx?.metadata?.planId || expectedPlanId || '');
    const plan = SERVER_PLANS[planId];

    if (!res.ok || !data.status || !tx || !plan) {
      return { statusCode: 502, body: JSON.stringify({ verified: false, error: data.message || 'Verification failed.' }) };
    }

    if (tx.status !== 'success' || tx.currency !== 'NGN' || Number(tx.amount) !== plan.amountKobo) {
      return {
        statusCode: 400,
        body: JSON.stringify({ verified: false, error: 'Payment status, currency, or amount verification failed.' }),
      };
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        verified: true,
        reference: tx.reference || reference,
        planId,
        amountNgn: plan.amountNgn,
        amountKobo: plan.amountKobo,
        currency: 'NGN',
        periodDays: plan.periodDays,
        paidAt: tx.paid_at,
        businessId: tx.metadata?.businessId,
        ownerId: tx.metadata?.ownerId,
      }),
    };
  } catch {
    return { statusCode: 500, body: JSON.stringify({ verified: false, error: 'Server verification error.' }) };
  }
};
