import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  FileText,
  Users,
  Briefcase,
  BarChart3,
  Globe,
  ShieldCheck,
  MessageSquare,
  Check,
  Menu,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AFRICAN_MARKETS, PLANS, SERVICE_CATEGORIES } from '../lib/plans';
import { formatMoney } from '../lib/format';
import { trackConversionEvent, useDocumentSeo } from '../lib/seo';
import { useApp } from '../contexts/AppContext';
import type { PlatformConfig } from '../types/models';

const HERO_IMG = '/src/assets/images/hero_service_team_1797791454714.jpg';
const SOLAR_IMG = '/src/assets/images/cat_solar_tech_1797791454771.jpg';
const CLEANING_IMG = '/src/assets/images/cat_cleaning_pro_1797791456094.jpg';
const HVAC_IMG = '/src/assets/images/cat_hvac_repair_1797791455471.jpg';

const FAQS = [
  {
    q: 'Do my customers pay into ServiceFlow Africa’s bank account?',
    a: 'No. Your invoices display your own business bank details and payment instructions so customers pay directly into your business account. ServiceFlow Africa only processes your SaaS subscription payment through Paystack.',
  },
  {
    q: 'How does the Founding Business Offer work?',
    a: 'The Founding Business Offer is a one-time ₦25,000 payment giving the first 100 paying businesses full Professional features for 90 days. After 90 days, optional renewal is ₦19,900/month and you are never charged automatically without consent.',
  },
  {
    q: 'Can I share quotations and invoices on WhatsApp?',
    a: 'Yes. Every quotation, invoice, booking confirmation, and payment reminder generates a pre-filled WhatsApp click-to-chat message and downloadable PDF. We do not claim automatic background messaging unless an official WhatsApp Business API is configured.',
  },
  {
    q: 'Which African countries and currencies are supported?',
    a: 'You can run your business records in Nigeria (NGN), Ghana (GHS), Kenya (KES), Uganda (UGX), and South Africa (ZAR). Online subscription billing via Paystack is live for Nigeria first, with other regional gateways planned.',
  },
  {
    q: 'Is my customer data private from other businesses?',
    a: 'Yes. Each business workspace is isolated using strict Cloud Firestore security rules. Only the workspace owner and authorized team members can access your customers, quotes, invoices, and jobs.',
  },
  {
    q: 'Does it work on small Android phones and slow internet?',
    a: 'Yes. ServiceFlow Africa is built mobile-first with compact layouts, zero horizontal scrolling, compressed image uploads, and lightweight database reads designed for everyday Android devices.',
  },
];

export function LandingPage() {
  useDocumentSeo(
    'ServiceFlow Africa – Run Your Service Business. Get Paid. Grow Faster.',
    'All-in-one CRM, quotations, invoices, job tracking, team management, and online booking software for African service businesses.'
  );
  const { user, business, navigate } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [previewTab, setPreviewTab] = useState<'quote' | 'invoice' | 'job'>('quote');
  const [platformCfg, setPlatformCfg] = useState<PlatformConfig | null>(null);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    trackConversionEvent('page_view', '/');
    getDoc(doc(db, 'platformConfig', 'settings'))
      .then((snap) => {
        if (snap.exists()) setPlatformCfg(snap.data() as PlatformConfig);
      })
      .catch(() => {
        // Public fallback defaults if not yet initialized
      });
  }, []);

  const foundingClaimed = platformCfg?.foundingOfferClaimed ?? 0;
  const foundingLimit = platformCfg?.foundingOfferLimit ?? 100;
  const foundingRemaining = Math.max(0, foundingLimit - foundingClaimed);
  const supportEmail = platformCfg?.supportEmail || 'support@serviceflowafrica.com';

  const handleGetStarted = () => {
    if (user) {
      navigate(business ? '/dashboard' : '/onboarding');
    } else {
      navigate('/auth?mode=register');
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#111c18] overflow-x-hidden">
      {/* Top Bar Contract: 3 zones only — brand wordmark, 4 nav links, 1 primary action */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#dfe5e2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-lg font-display font-extrabold tracking-tight text-[#0f1f1b] whitespace-nowrap shrink-0 cursor-pointer"
          >
            ServiceFlow Africa
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52605b]">
            <a href="#features" className="hover:text-[#0f1f1b] transition-colors whitespace-nowrap shrink-0">Features</a>
            <a href="#categories" className="hover:text-[#0f1f1b] transition-colors whitespace-nowrap shrink-0">Categories</a>
            <a href="#pricing" className="hover:text-[#0f1f1b] transition-colors whitespace-nowrap shrink-0">Pricing</a>
            <a href="#faq" className="hover:text-[#0f1f1b] transition-colors whitespace-nowrap shrink-0">FAQ</a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate(user ? (business ? '/dashboard' : '/onboarding') : '/auth')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0f1f1b] hover:bg-[#17302a] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? 'Open Dashboard' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 text-[#111c18] hover:bg-[#f7f9f8] rounded-lg cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#dfe5e2] bg-white px-4 py-3 flex flex-col gap-2 text-sm font-medium">
            <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-2 text-[#52605b]">Features</a>
            <a href="#categories" onClick={() => setMobileMenuOpen(false)} className="py-2 text-[#52605b]">Categories</a>
            <a href="#pricing" onClick={() => setMobileMenuOpen(false)} className="py-2 text-[#52605b]">Pricing</a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="py-2 text-[#52605b]">FAQ</a>
          </div>
        )}
      </header>

      {/* 1. Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#047857] tracking-wide mb-4">
              Built for Nigerian &amp; African service businesses
            </p>
            <h1 className="font-display font-extrabold text-[clamp(2.25rem,4.4vw,3.6rem)] leading-[1.08] tracking-[-0.025em] text-[#0f1f1b] text-balance">
              Stop Losing Customers, Jobs and Unpaid Invoices.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#52605b] leading-relaxed max-w-xl">
              Manage your customers, quotations, appointments, invoices and payments from one simple business dashboard.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleGetStarted}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-[#047857] hover:bg-[#065f46] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Start Managing My Business
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#pricing"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#0f1f1b] bg-white hover:bg-[#f7f9f8] border border-[#cfd7d3] rounded-lg transition-colors whitespace-nowrap"
              >
                View Pricing
              </a>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#52605b]">
              <span>Nigeria (NGN) live via Paystack</span>
              <span aria-hidden="true">·</span>
              <span>Free plan to start</span>
              <span aria-hidden="true">·</span>
              <span>Mobile-first for Android</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <div className="w-full h-full min-h-[280px] sm:min-h-[380px] rounded-xl overflow-hidden bg-[#0f1f1b] border border-[#dfe5e2]">
              {!imgFailed.hero ? (
                <img
                  src={HERO_IMG}
                  alt="Nigerian service business owner and technician reviewing scheduled field jobs on a tablet outside a commercial building"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed((p) => ({ ...p, hero: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-white/80 text-sm">
                  ServiceFlow Africa Field Operations
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clean 4-column value bar below hero split */}
        <div className="mt-12 pt-8 border-t border-[#dfe5e2] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { title: 'Customer CRM', desc: 'Keep phone numbers, service notes, and unpaid balances organized.' },
            { title: 'Quotes & Invoices', desc: 'Auto-numbered PDF documents ready to send on WhatsApp or email.' },
            { title: 'Job Dispatch', desc: 'Assign field staff, track status, deadlines, and completion photos.' },
            { title: 'Public Booking Link', desc: 'Share one link so customers submit bookings straight into your dashboard.' },
          ].map((item) => (
            <div key={item.title}>
              <h2 className="text-sm font-bold text-[#0f1f1b]">{item.title}</h2>
              <p className="text-sm text-[#52605b] mt-1 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. The Problem */}
      <section className="bg-[#0f1f1b] text-white py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display font-bold text-2xl sm:text-4xl tracking-tight text-balance">
              WhatsApp chats and notebooks cost real money every week.
            </h2>
            <p className="mt-4 text-base text-white/75 leading-relaxed">
              When customer requests live in scattered chats, quotes sit in Word files, and invoices have no follow-up record, profitable jobs slip through the cracks.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-white/15 pt-8">
            <div>
              <p className="font-mono text-xs text-emerald-300 mb-2">01</p>
              <h3 className="text-lg font-bold">Forgotten quotes &amp; follow-ups</h3>
              <p className="text-sm text-white/70 mt-2 leading-relaxed">
                A customer asks for a price on Tuesday. By Friday, the chat is buried under new messages and the job goes to a competitor.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-emerald-300 mb-2">02</p>
              <h3 className="text-lg font-bold">Unpaid balances nobody tracks</h3>
              <p className="text-sm text-white/70 mt-2 leading-relaxed">
                Partial transfers happen across bank alerts and cash. Without an invoice balance ledger, businesses lose track of who still owes money.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs text-emerald-300 mb-2">03</p>
              <h3 className="text-lg font-bold">Missed appointments &amp; crew confusion</h3>
              <p className="text-sm text-white/70 mt-2 leading-relaxed">
                Technicians arrive at the wrong address or without job notes, forcing repeat trips that drain fuel, time, and customer trust.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0f1f1b]">
            How ServiceFlow Africa works
          </h2>
          <p className="text-sm sm:text-base text-[#52605b] mt-2">
            Set up your private workspace in minutes — no technical background needed.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            {
              step: '01. Set up your workspace',
              text: 'Register your business, choose your country and currency (NGN, GHS, KES, UGX, ZAR), add your bank details for direct customer payments, and list your services.',
            },
            {
              step: '02. Quote, schedule & deliver',
              text: 'Add customers or receive requests via your public booking page. Create numbered PDF quotations, convert accepted quotes to invoices, and assign field jobs to staff.',
            },
            {
              step: '03. Record payments & grow',
              text: 'Track partial and full invoice payments, export official receipts, send WhatsApp reminders, and inspect real revenue and technician workload reports.',
            },
          ].map((s) => (
            <div key={s.step} className="border-t border-[#0f1f1b] pt-5">
              <h3 className="text-base font-bold text-[#0f1f1b]">{s.step}</h3>
              <p className="text-sm text-[#52605b] mt-2 leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Main Features — Asymmetric Bento Grid */}
      <section id="features" className="bg-[#f7f9f8] border-y border-[#dfe5e2] py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0f1f1b]">
              Everything required to run daily operations
            </h2>
            <p className="text-sm sm:text-base text-[#52605b] mt-2">
              Purpose-built tools that replace scattered spreadsheets, paper receipt books, and forgotten chats.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="md:col-span-2 bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
              <FileText className="w-5 h-5 text-[#047857] mb-4" />
              <h3 className="text-lg font-bold text-[#0f1f1b]">Quotation, Invoice &amp; Receipt Generator</h3>
              <p className="text-sm text-[#52605b] mt-2 max-w-xl leading-relaxed">
                Generate automatic quotation and invoice numbers with line items, discounts, tax rates, due dates, and your own business bank instructions. Export clean PDF documents and record partial payments accurately.
              </p>
            </div>

            <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
              <Users className="w-5 h-5 text-[#047857] mb-4" />
              <h3 className="text-lg font-bold text-[#0f1f1b]">Customer CRM</h3>
              <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
                Searchable database holding contact info, service history, internal notes, payments made, and outstanding balances per customer.
              </p>
            </div>

            <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
              <Briefcase className="w-5 h-5 text-[#047857] mb-4" />
              <h3 className="text-lg font-bold text-[#0f1f1b]">Jobs &amp; Appointments</h3>
              <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
                Assign jobs to technicians, track priority and status from Pending through Completed, record locations, and attach compressed job photos.
              </p>
            </div>

            <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
              <MessageSquare className="w-5 h-5 text-[#047857] mb-4" />
              <h3 className="text-lg font-bold text-[#0f1f1b]">WhatsApp Click-to-Chat</h3>
              <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
                Share quotes, invoices, booking confirmations, payment reminders, and completion messages using official WhatsApp share links.
              </p>
            </div>

            <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
              <BarChart3 className="w-5 h-5 text-[#047857] mb-4" />
              <h3 className="text-lg font-bold text-[#0f1f1b]">Finance &amp; Real Analytics</h3>
              <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
                Filter recorded revenue by day, week, month, or year. Every figure reflects live database records — clearly distinguishing manual entries from verified payments.
              </p>
            </div>

            <div className="md:col-span-2 bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
              <Globe className="w-5 h-5 text-[#047857] mb-4" />
              <h3 className="text-lg font-bold text-[#0f1f1b]">Public Booking Page &amp; Team Roles</h3>
              <p className="text-sm text-[#52605b] mt-2 max-w-xl leading-relaxed">
                Publish your own shareable booking link with services and prices. Customer submissions flow straight into your dashboard. Manage Owners, Administrators, Managers, and Employees with role-scoped access.
              </p>
            </div>

            <div className="bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
              <ShieldCheck className="w-5 h-5 text-[#047857] mb-4" />
              <h3 className="text-lg font-bold text-[#0f1f1b]">15% Affiliate Programme</h3>
              <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
                Refer other service businesses and earn 15% commission on eligible verified subscription revenue for their first 12 months.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Interactive Product Workflow Preview (no fake data claims) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="max-w-xl">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0f1f1b]">
              See the document structure your customers receive
            </h2>
            <p className="text-sm text-[#52605b] mt-2">
              Illustrative layout preview showing exact fields included in your live workspace.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-[#edf2ef] rounded-lg self-start">
            {[
              { id: 'quote', label: 'Quotation' },
              { id: 'invoice', label: 'Invoice' },
              { id: 'job', label: 'Job Sheet' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreviewTab(t.id as 'quote' | 'invoice' | 'job')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  previewTab === t.id ? 'bg-white text-[#0f1f1b] shadow-sm' : 'text-[#52605b] hover:text-[#0f1f1b]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
          <div className="bg-[#0f1f1b] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-display font-bold text-base">Example Layout · Your Business Name</p>
              <p className="text-xs text-white/70">Category · City · Business Phone</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm font-semibold">
                {previewTab === 'quote' ? 'QT-2026-0001' : previewTab === 'invoice' ? 'INV-2026-0001' : 'JOB-STATUS'}
              </p>
              <p className="text-xs text-emerald-300">
                {previewTab === 'quote' ? 'Draft / Sent / Accepted' : previewTab === 'invoice' ? 'Partial / Paid / Balance Due' : 'Scheduled → Completed'}
              </p>
            </div>
          </div>

          <div className="p-6 text-sm">
            {previewTab === 'quote' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-[#dfe5e2] pb-4">
                  <div>
                    <p className="text-xs text-[#52605b]">Prepared For</p>
                    <p className="font-semibold text-[#111c18] mt-0.5">Customer Name &amp; Contact</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#52605b]">Expiry &amp; Terms</p>
                    <p className="font-semibold text-[#111c18] mt-0.5">Configurable Validity Date</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-xs text-[#52605b]">Exports</p>
                    <p className="font-semibold text-[#047857] mt-0.5">PDF · WhatsApp · Email</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="text-xs text-[#52605b] border-b border-[#dfe5e2]">
                        <th className="py-2 pr-4 font-semibold">Service Description</th>
                        <th className="py-2 px-3 font-semibold text-right">Qty</th>
                        <th className="py-2 px-3 font-semibold text-right">Unit Price</th>
                        <th className="py-2 pl-3 font-semibold text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="tabular-nums text-[#111c18]">
                      <tr className="border-b border-[#edf2ef]">
                        <td className="py-3 pr-4">Line item description (auto-calculated)</td>
                        <td className="py-3 px-3 text-right">Qty</td>
                        <td className="py-3 px-3 text-right">Rate</td>
                        <td className="py-3 pl-3 text-right font-semibold">Subtotal</td>
                      </tr>
                      <tr>
                        <td colSpan={3} className="py-3 pr-4 text-right text-[#52605b]">Discount, optional Tax (%) &amp; Final Total</td>
                        <td className="py-3 pl-3 text-right font-bold text-[#047857]">Auto Total</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {previewTab === 'invoice' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <p className="text-xs text-[#52605b]">Balance Tracking</p>
                  <p className="font-semibold text-[#111c18]">
                    Records invoice total, partial deposits, payment method, reference, and remaining balance due.
                  </p>
                  <p className="text-xs text-[#52605b] pt-2">
                    Invoices are never marked paid automatically because a customer clicked a button. Payments are either manually recorded by your team or verified server-side.
                  </p>
                </div>
                <div className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-[#0f1f1b]">Direct Business Payment Instructions</p>
                  <p className="text-xs text-[#52605b]">Your Bank Name · Your Account Name · Your Account Number</p>
                  <p className="text-xs text-[#047857] pt-1">Customer pays directly to your business.</p>
                </div>
              </div>
            )}

            {previewTab === 'job' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Assignment', text: 'Customer link, site location, and assigned technician.' },
                  { label: 'Schedule', text: 'Appointment date, deadline, and priority level.' },
                  { label: 'Status Stages', text: 'Pending, Scheduled, In Progress, Completed, Cancelled.' },
                  { label: 'Completion Record', text: 'Internal notes, job photo upload, and WhatsApp update link.' },
                ].map((j) => (
                  <div key={j.label} className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-lg p-4">
                    <p className="text-xs font-bold text-[#0f1f1b]">{j.label}</p>
                    <p className="text-xs text-[#52605b] mt-1 leading-relaxed">{j.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. Supported Business Categories */}
      <section id="categories" className="bg-[#f7f9f8] border-y border-[#dfe5e2] py-16 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0f1f1b]">
              Built for appointment &amp; field-service businesses
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
            {[
              { img: SOLAR_IMG, key: 'solar', title: 'Solar & Electrical Contractors', desc: 'Quote inverter packages, track installation crews, and log staged milestone payments.' },
              { img: CLEANING_IMG, key: 'cleaning', title: 'Cleaning & Facility Teams', desc: 'Manage recurring commercial contracts, site schedules, and monthly invoices.' },
              { img: HVAC_IMG, key: 'hvac', title: 'AC, Plumbing & Repairs', desc: 'Dispatch technicians fast, record repair notes, and send receipts over WhatsApp.' },
            ].map((card) => (
              <div key={card.key} className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden flex flex-col">
                <div className="aspect-[4/3] bg-[#edf2ef] overflow-hidden">
                  {!imgFailed[card.key] ? (
                    <img
                      src={card.img}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed((p) => ({ ...p, [card.key]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#52605b]">{card.title}</div>
                  )}
                </div>
                <div className="p-5 flex-1">
                  <h3 className="text-base font-bold text-[#0f1f1b]">{card.title}</h3>
                  <p className="text-sm text-[#52605b] mt-1.5 leading-relaxed">{card.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#52605b] border-t border-[#dfe5e2] pt-6">
            {SERVICE_CATEGORIES.map((cat, idx) => (
              <span key={cat} className="inline-flex items-center gap-4">
                <span>{cat}</span>
                {idx < SERVICE_CATEGORIES.length - 1 && <span aria-hidden="true">·</span>}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Commercial Pricing */}
      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0f1f1b]">
            Simple, transparent pricing in Naira
          </h2>
          <p className="text-sm sm:text-base text-[#52605b] mt-2">
            Start free and upgrade when your business grows. Paid plans activate only after server-verified Paystack payment.
          </p>
        </div>

        {/* Founding Business Offer Highlight */}
        <div className="mb-8 bg-[#0f1f1b] text-white rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-emerald-300 mb-2">
              Founding Business Offer · {foundingRemaining} of {foundingLimit} slots remaining
            </p>
            <h3 className="text-xl sm:text-2xl font-display font-bold">
              Professional features for 90 days — {formatMoney(PLANS.founding.priceNgn, 'NGN')} one-time
            </h3>
            <p className="text-sm text-white/75 mt-2 leading-relaxed">
              {PLANS.founding.renewalNote}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(user ? '/dashboard?tab=billing&plan=founding' : '/auth?mode=register&plan=founding')}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-[#0f1f1b] bg-white hover:bg-[#edf2ef] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Claim Founding Offer
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {(['free', 'starter', 'professional', 'business'] as const).map((id) => {
            const p = PLANS[id];
            return (
              <div
                key={id}
                className={`rounded-xl p-6 flex flex-col border ${
                  p.highlighted
                    ? 'border-[#047857] bg-[#f7f9f8]'
                    : 'border-[#dfe5e2] bg-white'
                }`}
              >
                <div className="mb-4">
                  <h3 className="text-lg font-bold text-[#0f1f1b]">{p.name}</h3>
                  <p className="text-xs text-[#52605b] mt-0.5">{p.tagline}</p>
                </div>
                <div className="mb-5 pb-5 border-b border-[#dfe5e2]">
                  <span className="font-mono text-2xl font-bold text-[#0f1f1b] tabular-nums">
                    {formatMoney(p.priceNgn, 'NGN')}
                  </span>
                  <span className="text-xs text-[#52605b] ml-1.5">{p.billingLabel}</span>
                </div>
                <ul className="space-y-2.5 text-sm text-[#35443f] flex-1 mb-6">
                  {p.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      user
                        ? id === 'free'
                          ? '/dashboard'
                          : `/dashboard?tab=billing&plan=${id}`
                        : `/auth?mode=register&plan=${id}`
                    )
                  }
                  className={`w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
                    p.highlighted
                      ? 'bg-[#047857] hover:bg-[#065f46] text-white'
                      : 'bg-white hover:bg-[#f7f9f8] text-[#0f1f1b] border border-[#cfd7d3]'
                  }`}
                >
                  {id === 'free' ? 'Start Free' : `Choose ${p.name}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Markets strip */}
        <div className="mt-10 pt-6 border-t border-[#dfe5e2] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#52605b]">
          <span className="font-semibold text-[#111c18]">Supported workspace currencies:</span>
          {AFRICAN_MARKETS.map((m) => (
            <span key={m.country}>
              {m.name} ({m.currency}){m.paymentsLive ? ' — Online billing live' : ' — Records supported'}
            </span>
          ))}
        </div>
      </section>

      {/* 8. FAQ */}
      <section id="faq" className="bg-[#f7f9f8] border-y border-[#dfe5e2] py-16 lg:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[#0f1f1b] mb-8">
            Frequently asked questions
          </h2>
          <div className="divide-y divide-[#dfe5e2] border-y border-[#dfe5e2]">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-[#0f1f1b]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#52605b] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-5 text-sm text-[#52605b] leading-relaxed pr-8">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. Trust, Security & Contact */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7">
            <h2 className="font-display font-bold text-2xl tracking-tight text-[#0f1f1b]">
              Security &amp; transparency built in
            </h2>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm text-[#52605b]">
              <div>
                <h3 className="font-semibold text-[#111c18]">Server-verified Paystack billing</h3>
                <p className="mt-1 leading-relaxed">Paid features unlock only after Paystack transaction verification confirms amount, currency, and reference.</p>
              </div>
              <div>
                <h3 className="font-semibold text-[#111c18]">Private business isolation</h3>
                <p className="mt-1 leading-relaxed">Cloud Firestore security rules prevent any business from reading or modifying another business’s records.</p>
              </div>
              <div>
                <h3 className="font-semibold text-[#111c18]">Zero hidden card storage</h3>
                <p className="mt-1 leading-relaxed">ServiceFlow Africa never collects or stores your card numbers on our servers.</p>
              </div>
              <div>
                <h3 className="font-semibold text-[#111c18]">Direct customer collections</h3>
                <p className="mt-1 leading-relaxed">Your customers pay into your own bank details shown on your invoices and receipts.</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#f7f9f8] border border-[#dfe5e2] rounded-xl p-6 flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold text-[#0f1f1b]">Contact &amp; Support</h3>
              <p className="text-sm text-[#52605b] mt-2 leading-relaxed">
                Questions about onboarding, the Founding Business Offer, or joining the 15% affiliate programme?
              </p>
              <div className="mt-5 space-y-2 text-sm">
                <p>
                  <span className="text-[#52605b]">Email: </span>
                  <a href={`mailto:${supportEmail}`} className="font-semibold text-[#047857] hover:underline">
                    {supportEmail}
                  </a>
                </p>
                {platformCfg?.supportPhone && (
                  <p>
                    <span className="text-[#52605b]">Phone: </span>
                    <span className="font-semibold text-[#111c18]">{platformCfg.supportPhone}</span>
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleGetStarted}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#047857] hover:bg-[#065f46] rounded-lg transition-colors cursor-pointer"
            >
              Start Managing My Business
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-[#dfe5e2] bg-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#52605b]">
          <p className="font-semibold text-[#0f1f1b]">ServiceFlow Africa</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <a href="#features" className="hover:text-[#0f1f1b]">Features</a>
            <button type="button" onClick={() => navigate('/categories/solar')} className="hover:text-[#0f1f1b] cursor-pointer">Solar</button>
            <button type="button" onClick={() => navigate('/categories/cleaning')} className="hover:text-[#0f1f1b] cursor-pointer">Cleaning</button>
            <button type="button" onClick={() => navigate('/categories/hvac')} className="hover:text-[#0f1f1b] cursor-pointer">HVAC</button>
            <button type="button" onClick={() => navigate('/pricing')} className="hover:text-[#0f1f1b] cursor-pointer">Pricing</button>
            <button type="button" onClick={() => navigate('/help')} className="hover:text-[#0f1f1b] cursor-pointer">Help Centre</button>
            <button type="button" onClick={() => navigate('/auth')} className="hover:text-[#0f1f1b] cursor-pointer">
              Sign In
            </button>
          </div>
          <p>© {new Date().getFullYear()} ServiceFlow Africa. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
