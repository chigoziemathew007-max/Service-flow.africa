import type { Business, PlanId } from '../types/models';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  priceNgn: number;
  billingLabel: string;
  periodDays: number;
  renewalNote?: string;
  limits: {
    customers: number;
    quotationsPerMonth: number;
    invoicesPerMonth: number;
    employees: number;
    pdfExport: boolean;
    jobsModule: boolean;
    analytics: boolean;
    bookingPage: boolean;
    paymentTracking: boolean;
    advancedReports: boolean;
    prioritySupport: boolean;
  };
  features: string[];
  highlighted?: boolean;
}

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'Try ServiceFlow for your basic setup',
    priceNgn: 0,
    billingLabel: 'forever',
    periodDays: 0,
    limits: {
      customers: 10,
      quotationsPerMonth: 5,
      invoicesPerMonth: 3,
      employees: 1,
      pdfExport: false,
      jobsModule: false,
      analytics: false,
      bookingPage: false,
      paymentTracking: false,
      advancedReports: false,
      prioritySupport: false,
    },
    features: [
      'Basic business profile',
      'Up to 10 customer records',
      'Up to 5 quotations per month',
      'Up to 3 invoices per month',
      'Basic overview dashboard',
    ],
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    tagline: 'For solo operators and small crews',
    priceNgn: 9900,
    billingLabel: '/ month',
    periodDays: 30,
    limits: {
      customers: 150,
      quotationsPerMonth: 9999,
      invoicesPerMonth: 9999,
      employees: 3,
      pdfExport: true,
      jobsModule: true,
      analytics: false,
      bookingPage: false,
      paymentTracking: true,
      advancedReports: false,
      prioritySupport: false,
    },
    features: [
      'Up to 150 customers',
      'Unlimited quotations & invoices',
      'PDF export & printable receipts',
      'Basic job & appointment tracking',
      'WhatsApp click-to-chat sharing',
      'Up to 3 team records',
    ],
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    tagline: 'For growing service companies',
    priceNgn: 19900,
    billingLabel: '/ month',
    periodDays: 30,
    highlighted: true,
    limits: {
      customers: 99999,
      quotationsPerMonth: 99999,
      invoicesPerMonth: 99999,
      employees: 12,
      pdfExport: true,
      jobsModule: true,
      analytics: true,
      bookingPage: true,
      paymentTracking: true,
      advancedReports: true,
      prioritySupport: false,
    },
    features: [
      'Everything in Starter',
      'Unlimited customers & documents',
      'Public business booking page',
      'Employee roles & workload tracking',
      'Full customer payment history',
      'Revenue & job analytics dashboard',
      'Up to 12 team members',
    ],
  },
  business: {
    id: 'business',
    name: 'Business',
    tagline: 'For multi-crew operations',
    priceNgn: 39900,
    billingLabel: '/ month',
    periodDays: 30,
    limits: {
      customers: 999999,
      quotationsPerMonth: 999999,
      invoicesPerMonth: 999999,
      employees: 60,
      pdfExport: true,
      jobsModule: true,
      analytics: true,
      bookingPage: true,
      paymentTracking: true,
      advancedReports: true,
      prioritySupport: true,
    },
    features: [
      'Everything in Professional',
      'Up to 60 employee accounts',
      'Expanded operational limits',
      'Detailed period revenue reports',
      'Priority WhatsApp & email support',
      'Multi-crew job assignment',
    ],
  },
  founding: {
    id: 'founding',
    name: 'Founding Business Offer',
    tagline: 'Limited to the first 100 paying businesses',
    priceNgn: 25000,
    billingLabel: 'one-time · 90 days',
    periodDays: 90,
    renewalNote: 'Includes all Professional features for 90 days. After 90 days, optional renewal is ₦19,900/month — never charged automatically.',
    limits: {
      customers: 99999,
      quotationsPerMonth: 99999,
      invoicesPerMonth: 99999,
      employees: 12,
      pdfExport: true,
      jobsModule: true,
      analytics: true,
      bookingPage: true,
      paymentTracking: true,
      advancedReports: true,
      prioritySupport: true,
    },
    features: [
      'Full Professional features for 90 days',
      'Unlimited customers, quotes & invoices',
      'Public booking page & lead capture',
      'Analytics, team roles & PDF export',
      'No automatic charge after 90 days',
      'Priority onboarding guidance',
    ],
  },
};

export const GRACE_PERIOD_DAYS = 3;

export function estimatePaystackFeeNgn(amountNgn: number): number {
  if (!Number.isFinite(amountNgn) || amountNgn <= 0) return 0;
  // Standard Paystack Nigeria local card/transfer formula: 1.5% + ₦100 (₦100 waived under ₦2,500), capped at ₦2,000
  const flat = amountNgn < 2500 ? 0 : 100;
  return Math.min(2000, Math.round(amountNgn * 0.015 + flat));
}

export function getEffectivePlan(business: Business | null): {
  planId: PlanId;
  plan: PlanDefinition;
  isExpired: boolean;
  inGracePeriod: boolean;
  cancelAtPeriodEnd: boolean;
  daysRemaining: number | null;
} {
  if (!business) {
    return { planId: 'free', plan: PLANS.free, isExpired: false, inGracePeriod: false, cancelAtPeriodEnd: false, daysRemaining: null };
  }

  const cancelAtPeriodEnd = Boolean(business.cancelAtPeriodEnd);

  if (business.planId === 'free' || business.subscriptionStatus === 'free') {
    return { planId: 'free', plan: PLANS.free, isExpired: false, inGracePeriod: false, cancelAtPeriodEnd: false, daysRemaining: null };
  }

  if (business.subscriptionStatus === 'suspended' || business.suspended) {
    return { planId: 'free', plan: PLANS.free, isExpired: true, inGracePeriod: false, cancelAtPeriodEnd, daysRemaining: 0 };
  }

  if (business.subscriptionExpiresAt) {
    const expiresMs = new Date(business.subscriptionExpiresAt).getTime();
    const nowMs = Date.now();
    const diffDays = Math.ceil((expiresMs - nowMs) / (1000 * 60 * 60 * 24));
    if (Number.isNaN(expiresMs)) {
      return { planId: 'free', plan: PLANS.free, isExpired: true, inGracePeriod: false, cancelAtPeriodEnd, daysRemaining: 0 };
    }
    if (expiresMs <= nowMs) {
      // Allow short grace period ONLY if past_due and not explicitly cancelled
      const graceMs = expiresMs + GRACE_PERIOD_DAYS * 86400_000;
      if (!cancelAtPeriodEnd && business.subscriptionStatus === 'past_due' && nowMs <= graceMs) {
        return {
          planId: business.planId,
          plan: PLANS[business.planId] || PLANS.free,
          isExpired: false,
          inGracePeriod: true,
          cancelAtPeriodEnd,
          daysRemaining: 0,
        };
      }
      return { planId: 'free', plan: PLANS.free, isExpired: true, inGracePeriod: false, cancelAtPeriodEnd, daysRemaining: 0 };
    }
    return {
      planId: business.planId,
      plan: PLANS[business.planId] || PLANS.free,
      isExpired: false,
      inGracePeriod: false,
      cancelAtPeriodEnd,
      daysRemaining: diffDays,
    };
  }

  if (business.subscriptionStatus === 'active') {
    return {
      planId: business.planId,
      plan: PLANS[business.planId] || PLANS.free,
      isExpired: false,
      inGracePeriod: false,
      cancelAtPeriodEnd,
      daysRemaining: null,
    };
  }

  return { planId: 'free', plan: PLANS.free, isExpired: true, inGracePeriod: false, cancelAtPeriodEnd, daysRemaining: 0 };
}

export const SERVICE_CATEGORIES = [
  'Solar & Inverter Installation',
  'Commercial & Home Cleaning',
  'Air-Conditioning & HVAC',
  'Electrical Contracting',
  'Plumbing & Water Systems',
  'Repairs & Maintenance',
  'Event Planning & Management',
  'Property Maintenance',
  'Generator Servicing',
  'Security & CCTV Installation',
  'Interior Finishing & Painting',
  'Other Field Service',
];

export const AFRICAN_MARKETS: {
  country: 'NG' | 'GH' | 'KE' | 'UG' | 'ZA';
  name: string;
  currency: 'NGN' | 'GHS' | 'KES' | 'UGX' | 'ZAR';
  symbol: string;
  locale: string;
  dialCode: string;
  paymentsLive: boolean;
}[] = [
  { country: 'NG', name: 'Nigeria', currency: 'NGN', symbol: '₦', locale: 'en-NG', dialCode: '+234', paymentsLive: true },
  { country: 'GH', name: 'Ghana', currency: 'GHS', symbol: 'GH₵', locale: 'en-GH', dialCode: '+233', paymentsLive: false },
  { country: 'KE', name: 'Kenya', currency: 'KES', symbol: 'KSh', locale: 'en-KE', dialCode: '+254', paymentsLive: false },
  { country: 'UG', name: 'Uganda', currency: 'UGX', symbol: 'USh', locale: 'en-UG', dialCode: '+256', paymentsLive: false },
  { country: 'ZA', name: 'South Africa', currency: 'ZAR', symbol: 'R', locale: 'en-ZA', dialCode: '+27', paymentsLive: false },
];
