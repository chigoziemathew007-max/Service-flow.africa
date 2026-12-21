export interface HelpArticle {
  id: string;
  category: 'Getting Started' | 'Payments & Billing' | 'Documents & Jobs' | 'Booking Page' | 'Account & Security' | 'Affiliates';
  title: string;
  summary: string;
  steps: string[];
  keywords: string[];
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: 'start-workspace',
    category: 'Getting Started',
    title: 'How to set up your business workspace in 3 minutes',
    summary: 'Complete onboarding independently without waiting for manual approval.',
    steps: [
      'Register with Google Sign-In or your email address and password.',
      'Enter your business name, category, country, and workspace currency (NGN, GHS, KES, UGX, or ZAR).',
      'Add your own bank name, account name, and account number so customer invoices show direct payment instructions.',
      'Open Customers to add your first client, then create your first quotation or invoice.',
    ],
    keywords: ['start', 'onboarding', 'setup', 'workspace', 'register', 'new'],
  },
  {
    id: 'email-verify',
    category: 'Account & Security',
    title: 'How to verify your email or reset your password',
    summary: 'Fix login issues and keep your workspace recovery protected.',
    steps: [
      'If you signed up with email/password, check your inbox (and spam folder) for the Firebase verification email.',
      'Inside Dashboard → Settings, click "Resend Verification Email" if the first link expired.',
      'Forgot your password? Visit Sign In → Forgot password? to receive a secure reset link immediately.',
      'Google Sign-In users are verified automatically by Google.',
    ],
    keywords: ['email', 'verify', 'verification', 'password', 'reset', 'login', 'locked'],
  },
  {
    id: 'paystack-billing',
    category: 'Payments & Billing',
    title: 'How subscriptions activate after Paystack payment',
    summary: 'No manual owner approval is needed once your payment is verified by the server.',
    steps: [
      'Go to Dashboard → Billing and select Starter, Professional, Business, or the Founding Business Offer.',
      'Complete payment securely on Paystack’s official checkout page.',
      'Paystack redirects back to your billing screen and calls our server verification endpoint.',
      'Paid access unlocks only after server-side confirmation verifies exact amount (in kobo), NGN currency, and transaction reference.',
      'Duplicate webhooks for the same reference are safely ignored so you are never double-processed.',
    ],
    keywords: ['paystack', 'payment', 'activate', 'upgrade', 'subscription', 'pending', 'failed', 'verify'],
  },
  {
    id: 'cancel-refund',
    category: 'Payments & Billing',
    title: 'How to cancel your subscription or request a refund',
    summary: 'Self-service cancellation stops future renewals without deleting your business records.',
    steps: [
      'Open Dashboard → Billing → Manage Subscription.',
      'Click "Cancel at Period End" — you keep paid access until your current paid period finishes, then revert to Free automatically.',
      'Your customer, quotation, invoice, and job records are never deleted when downgrading.',
      'To request a refund review, use the Refund Request form in Billing. Refunds are reviewed manually against Paystack transaction records.',
    ],
    keywords: ['cancel', 'refund', 'downgrade', 'stop', 'expire', 'grace'],
  },
  {
    id: 'quotes-invoices',
    category: 'Documents & Jobs',
    title: 'Creating PDF quotations, invoices, and official receipts',
    summary: 'Send clear documents over WhatsApp and track partial payments accurately.',
    steps: [
      'Open Dashboard → Quotations → New Quotation. Select a customer and enter line items, discount, and optional tax.',
      'Click the download icon to export a PDF or the WhatsApp icon to launch a pre-filled click-to-chat message.',
      'When approved, click Convert to Invoice to turn the quotation into an auto-numbered invoice.',
      'After confirming cash or bank alert receipt, click Record Payment to log partial or full amounts and generate a receipt PDF.',
      'Remember: customer invoice payments go directly into your own bank account, never into ServiceFlow Africa.',
    ],
    keywords: ['quote', 'quotation', 'invoice', 'receipt', 'pdf', 'whatsapp', 'partial', 'balance'],
  },
  {
    id: 'public-booking',
    category: 'Booking Page',
    title: 'Publishing your shareable business booking page',
    summary: 'Let customers submit requests 24/7 straight into your dashboard.',
    steps: [
      'Upgrade to Professional, Business, or the Founding Business Offer.',
      'Open Dashboard → Booking Page and add your services with starting prices and duration.',
      'Copy your unique link (/book/your-business-slug) and share it on Instagram, WhatsApp Business, or Google Business Profile.',
      'New booking submissions appear inside your dashboard where you can convert them into scheduled jobs with one click.',
    ],
    keywords: ['booking', 'link', 'share', 'public', 'service', 'catalog', 'availability'],
  },
  {
    id: 'data-export',
    category: 'Account & Security',
    title: 'Exporting your business data (JSON & CSV)',
    summary: 'Download complete backups of your workspace records anytime.',
    steps: [
      'Open Dashboard → Settings.',
      'Scroll to Data Export & Ownership.',
      'Choose Download Full Workspace Backup (JSON), Export Customers (CSV), or Export Invoices (CSV).',
    ],
    keywords: ['export', 'backup', 'csv', 'json', 'download', 'data'],
  },
  {
    id: 'affiliate-terms',
    category: 'Affiliates',
    title: 'How the 15% affiliate programme works',
    summary: 'Transparent referral tracking and withdrawal approval rules.',
    steps: [
      'Open Dashboard → Affiliates and submit an application to receive your unique referral code.',
      'Share your link (/auth?mode=register&ref=YOURCODE) with service business owners.',
      'Approved affiliates earn 15% commission on eligible verified subscription revenue for the first 12 months.',
      'Commissions never apply to failed, refunded, or fraudulent transactions. Payout requests require administrator approval.',
    ],
    keywords: ['affiliate', 'referral', 'commission', 'withdraw', 'payout', 'earn', '15%'],
  },
];

export function matchHelpArticles(query: string): HelpArticle[] {
  const q = query.trim().toLowerCase();
  if (!q) return HELP_ARTICLES;
  const terms = q.split(/\s+/).filter(Boolean);
  return HELP_ARTICLES.filter((art) => {
    const haystack = `${art.title} ${art.summary} ${art.category} ${art.keywords.join(' ')} ${art.steps.join(' ')}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

export interface AutoSupportReply {
  matched: boolean;
  topic: string;
  answer: string;
  actionLabel?: string;
  actionPath?: string;
}

export const QUICK_TROUBLESHOOT_TOPICS = [
  'Payment pending or failed',
  'Forgot password / verify email',
  'Booking page link not showing',
  'Export invoice or receipt PDF',
  'Cancel plan or request refund',
  'Affiliate link & commission',
];

export function runAutomatedTroubleshooter(question: string): AutoSupportReply {
  const q = question.trim().toLowerCase();
  if (!q) {
    return {
      matched: false,
      topic: 'General',
      answer: 'Enter your question or pick a quick topic above for an instant automated answer.',
    };
  }
  if (/paystack|pending|charge|debit|failed|activate|upgrade/.test(q)) {
    return {
      matched: true,
      topic: 'Payments & Verification',
      answer:
        'Subscriptions unlock only after server-side Paystack verification confirms exact amount (kobo), NGN currency, and reference. If your card was debited while status shows pending, reopen Dashboard → Billing with your reference or submit a support ticket including the Paystack reference ID so we can verify it directly.',
      actionLabel: 'Open Billing',
      actionPath: '/dashboard?tab=billing',
    };
  }
  if (/password|login|sign in|verify|email|locked|reset/.test(q)) {
    return {
      matched: true,
      topic: 'Account & Login',
      answer:
        'Use Sign In → Forgot password to receive an instant reset email. If your email is unverified, open Dashboard → Settings and click "Resend Verification Email". Google Sign-In accounts are verified automatically.',
      actionLabel: 'Open Settings',
      actionPath: '/dashboard?tab=settings',
    };
  }
  if (/book|slug|link|enquiry|calendar/.test(q)) {
    return {
      matched: true,
      topic: 'Public Booking Page',
      answer:
        'Your shareable booking page (/book/your-slug) requires Professional, Business, or the Founding Business Offer. Make sure Online Booking is toggled ON in Dashboard → Booking Page and add at least one active service.',
      actionLabel: 'Manage Booking Page',
      actionPath: '/dashboard?tab=booking',
    };
  }
  if (/pdf|invoice|quote|receipt|deposit|whatsapp/.test(q)) {
    return {
      matched: true,
      topic: 'Quotations, Invoices & Receipts',
      answer:
        'PDF downloads are generated right in your browser (Starter plan and above). To log a 50% or 70% customer deposit, open Invoices → Record Payment and pick a preset or enter the exact amount received in your own bank account.',
      actionLabel: 'Open Invoices',
      actionPath: '/dashboard?tab=invoices',
    };
  }
  if (/cancel|refund|downgrade|grace|expire/.test(q)) {
    return {
      matched: true,
      topic: 'Cancellation & Refunds',
      answer:
        'Click "Cancel at Period End" inside Dashboard → Billing to stop renewals without losing your data. For refunds, submit your transaction reference via the Refund Request form — refunds are reviewed against Paystack records and never auto-issued blindly.',
      actionLabel: 'Manage Subscription',
      actionPath: '/dashboard?tab=billing',
    };
  }
  if (/affiliate|referral|commission|withdraw|payout|click/.test(q)) {
    return {
      matched: true,
      topic: 'Affiliates & Payouts',
      answer:
        'Share your unique referral link from Dashboard → Affiliates. Clicks, signups, and verified conversions update automatically inside your partner dashboard. Self-referrals are blocked, and withdrawals (min ₦1,000) require administrator payout confirmation.',
      actionLabel: 'Open Affiliate Dashboard',
      actionPath: '/dashboard?tab=affiliate',
    };
  }
  return {
    matched: false,
    topic: 'Needs Human Review',
    answer:
      'No built-in guide matched this exact issue. We never guess or pretend a problem is resolved — please submit a tracked support ticket below so the platform team can review it.',
  };
}


export interface CategoryLandingContent {
  slug: string;
  name: string;
  headline: string;
  subtitle: string;
  workflow: string[];
  recommendedServices: string[];
  imageKey: 'solar' | 'cleaning' | 'hvac' | 'hero';
}

export const CATEGORY_PAGES: Record<string, CategoryLandingContent> = {
  solar: {
    slug: 'solar',
    name: 'Solar & Inverter Installation',
    headline: 'Quote Solar Packages, Assign Installers & Track Milestone Payments',
    subtitle: 'Built for Nigerian and African solar engineers managing residential and commercial inverter installations.',
    workflow: [
      'Itemize panels, lithium batteries, inverters, racking, and workmanship in numbered PDF quotations.',
      'Collect 60%–70% mobilization deposits and track final commissioning balances clearly.',
      'Assign technicians with site location, deadlines, and installation completion photos.',
    ],
    recommendedServices: ['5kVA Hybrid Solar Installation', 'Inverter Diagnostics & Repair', 'Solar Panel Cleaning & Audit'],
    imageKey: 'solar',
  },
  cleaning: {
    slug: 'cleaning',
    name: 'Commercial & Home Cleaning',
    headline: 'Keep Recurring Cleaning Contracts & Teams Organized',
    subtitle: 'Run residential deep cleans and corporate facility contracts without losing track of visits or unpaid invoices.',
    workflow: [
      'Maintain client addresses, gate instructions, and preferred cleaning checklists in one CRM.',
      'Publish fixed-price deep cleaning packages on your shareable public booking page.',
      'Send monthly PDF invoices with your bank details and WhatsApp payment reminders.',
    ],
    recommendedServices: ['Post-Construction Deep Clean', '3-Bedroom Apartment Refresh', 'Monthly Office Janitorial Contract'],
    imageKey: 'cleaning',
  },
  hvac: {
    slug: 'hvac',
    name: 'Air-Conditioning & HVAC',
    headline: 'Dispatch AC Technicians Faster & Stop Missing Service Calls',
    subtitle: 'Track split-unit servicing, gas refills, installations, and commercial chiller maintenance effortlessly.',
    workflow: [
      'Log every customer’s AC units, tonnage, and service history inside their CRM profile.',
      'Assign technicians to urgent repairs and attach before/after job photos.',
      'Issue receipts immediately after confirming bank transfer or cash payment.',
    ],
    recommendedServices: ['Split AC Preventive Servicing', 'Refrigerant Leak Check & Refill', 'New AC Unit Installation'],
    imageKey: 'hvac',
  },
  electrical: {
    slug: 'electrical',
    name: 'Electrical Contracting',
    headline: 'Estimate Wiring Jobs Accurately & Track Project Balances',
    subtitle: 'Manage residential rewiring, DB panel upgrades, and commercial electrical maintenance cleanly.',
    workflow: [
      'Send structured material-and-labour quotations that convert directly to invoices.',
      'Track phased progress payments so materials never come out of your pocket unnoticed.',
      'Keep technician assignments and completion notes documented for every site.',
    ],
    recommendedServices: ['DB Board Upgrade & Inspection', 'Full Apartment Rewiring', 'Changeover Switch Installation'],
    imageKey: 'hero',
  },
  plumbing: {
    slug: 'plumbing',
    name: 'Plumbing & Water Systems',
    headline: 'Turn Emergency Repair Calls into Organized Paid Jobs',
    subtitle: 'Track leak repairs, borehole pumping systems, and bathroom installations from booking through receipt.',
    workflow: [
      'Capture customer address, fault description, and preferred time on your public booking page.',
      'Assign plumbers quickly and update job status from Pending to Completed.',
      'Send clear PDF invoices and WhatsApp completion confirmations.',
    ],
    recommendedServices: ['Emergency Pipe Leak Repair', 'Borehole Pump Maintenance', 'Overhead Tank Installation'],
    imageKey: 'hero',
  },
  events: {
    slug: 'events',
    name: 'Event Planning & Management',
    headline: 'Manage Vendor Quotes, Event Dates & Client Installments',
    subtitle: 'Keep client budgets, deposits, schedules, and balances transparent for weddings, corporate events, and parties.',
    workflow: [
      'Build detailed event proposals and convert approved packages into installment invoices.',
      'Record multiple partial deposits accurately with automatic remaining balance calculation.',
      'Coordinate setup crews with clear dates, venue addresses, and internal task notes.',
    ],
    recommendedServices: ['Full Corporate Event Coordination', 'Wedding Planning & Vendor Management', 'Event Setup & Styling'],
    imageKey: 'hero',
  },
};
