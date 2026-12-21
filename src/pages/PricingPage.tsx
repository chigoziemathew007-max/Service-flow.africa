import { useEffect } from 'react';
import { ArrowLeft, Check, Minus } from 'lucide-react';
import { PLANS } from '../lib/plans';
import { formatMoney } from '../lib/format';
import { trackConversionEvent, useDocumentSeo } from '../lib/seo';
import { useApp } from '../contexts/AppContext';
import { btnPrimary } from '../components/UiPrimitives';

export function PricingPage() {
  useDocumentSeo(
    'Pricing Plans – ServiceFlow Africa',
    'Compare Free, Starter (₦9,900), Professional (₦19,900), Business (₦39,900), and the Founding Business Offer (₦25,000 for 90 days).'
  );

  const { user, navigate } = useApp();

  useEffect(() => {
    trackConversionEvent('pricing_view', '/pricing');
  }, []);

  const choosePlan = (planId: string) => {
    trackConversionEvent('cta_click', '/pricing', planId);
    if (user) {
      navigate(planId === 'free' ? '/dashboard' : `/dashboard?tab=billing&plan=${planId}`);
    } else {
      navigate(`/auth?mode=register&plan=${planId}`);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f9f8] text-[#111c18]">
      <header className="sticky top-0 z-40 bg-white border-b border-[#dfe5e2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#52605b] hover:text-[#0f1f1b] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <span className="font-display font-extrabold text-base text-[#0f1f1b]">ServiceFlow Africa</span>
          <button type="button" onClick={() => navigate('/help')} className="text-sm font-semibold text-[#047857] hover:underline cursor-pointer">
            Help Centre
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#0f1f1b] tracking-tight">
            Transparent SaaS pricing with zero automatic traps
          </h1>
          <p className="text-sm sm:text-base text-[#52605b] mt-3 leading-relaxed">
            Every paid subscription activates automatically after server-verified Paystack confirmation. Cancel anytime from your dashboard without emailing us.
          </p>
        </div>

        {/* Founding Offer */}
        <div className="bg-[#0f1f1b] text-white rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-emerald-300">Founding Business Offer · First 100 Paying Businesses</p>
            <h2 className="font-display text-2xl font-bold mt-1">
              {formatMoney(PLANS.founding.priceNgn, 'NGN')} one-time · 90 days of Professional
            </h2>
            <p className="text-sm text-white/75 mt-2">{PLANS.founding.renewalNote}</p>
          </div>
          <button type="button" onClick={() => choosePlan('founding')} className="px-6 py-3.5 text-sm font-semibold text-[#0f1f1b] bg-white hover:bg-[#edf2ef] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
            Claim Founding Offer
          </button>
        </div>

        {/* Full Feature Matrix */}
        <div className="bg-white border border-[#dfe5e2] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#f7f9f8] border-b border-[#dfe5e2]">
                  <th className="py-4 px-5 font-bold text-[#0f1f1b]">Feature / Limit</th>
                  {(['free', 'starter', 'professional', 'business'] as const).map((id) => (
                    <th key={id} className="py-4 px-4 text-center">
                      <p className="font-bold text-[#0f1f1b]">{PLANS[id].name}</p>
                      <p className="font-mono text-xs text-[#047857] mt-0.5 tabular-nums">
                        {formatMoney(PLANS[id].priceNgn, 'NGN')}
                      </p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ef] text-xs sm:text-sm tabular-nums">
                {[
                  { label: 'Customer Records', vals: ['10', '150', 'Unlimited', 'Unlimited'] },
                  { label: 'Quotations / Month', vals: ['5', 'Unlimited', 'Unlimited', 'Unlimited'] },
                  { label: 'Invoices / Month', vals: ['3', 'Unlimited', 'Unlimited', 'Unlimited'] },
                  { label: 'Team Member Records', vals: ['1', '3', '12', '60'] },
                  { label: 'PDF Export & Receipts', vals: [false, true, true, true] },
                  { label: 'Jobs & Appointments', vals: [false, true, true, true] },
                  { label: 'Public Booking Page', vals: [false, false, true, true] },
                  { label: 'Analytics & Revenue Trends', vals: [false, false, true, true] },
                  { label: 'Priority Support', vals: [false, false, false, true] },
                ].map((row) => (
                  <tr key={row.label}>
                    <td className="py-3.5 px-5 font-medium text-[#111c18]">{row.label}</td>
                    {row.vals.map((val, i) => (
                      <td key={i} className="py-3.5 px-4 text-center">
                        {typeof val === 'boolean' ? (
                          val ? (
                            <Check className="w-4 h-4 text-[#047857] mx-auto" />
                          ) : (
                            <Minus className="w-4 h-4 text-[#b2bcb7] mx-auto" />
                          )
                        ) : (
                          <span className="font-medium text-[#35443f]">{val}</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="py-4 px-5" />
                  {(['free', 'starter', 'professional', 'business'] as const).map((id) => (
                    <td key={id} className="py-4 px-3 text-center">
                      <button type="button" onClick={() => choosePlan(id)} className={`${btnPrimary} text-xs px-3 py-2`}>
                        Select {PLANS[id].name}
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Policies */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-[#52605b]">
          <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
            <h3 className="font-bold text-[#0f1f1b]">Upgrade &amp; Downgrade Rules</h3>
            <p className="mt-2 leading-relaxed">
              Upgrades unlock immediately after server-verified payment. Cancelling or downgrading takes effect at the end of your current paid period — your business data stays safe.
            </p>
          </div>
          <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
            <h3 className="font-bold text-[#0f1f1b]">Grace Period &amp; Expiry</h3>
            <p className="mt-2 leading-relaxed">
              If a renewal payment fails, past-due accounts receive a 3-day grace window before automatically reverting to Free limits. Explicitly cancelled plans revert immediately when the paid period ends.
            </p>
          </div>
          <div className="bg-white border border-[#dfe5e2] rounded-xl p-5">
            <h3 className="font-bold text-[#0f1f1b]">Refund Policy</h3>
            <p className="mt-2 leading-relaxed">
              Submit refund requests inside Dashboard → Billing. Every refund is checked against verified Paystack transaction references and never processed blindly.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
