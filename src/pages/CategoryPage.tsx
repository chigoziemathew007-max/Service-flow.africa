import { useEffect } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { CATEGORY_PAGES } from '../data/helpContent';
import { trackConversionEvent, useDocumentSeo } from '../lib/seo';
import { useApp } from '../contexts/AppContext';
import { btnPrimary, btnSecondary } from '../components/UiPrimitives';

const IMAGES: Record<'solar' | 'cleaning' | 'hvac' | 'hero', string> = {
  solar: '/src/assets/images/cat_solar_tech_1797791454771.jpg',
  cleaning: '/src/assets/images/cat_cleaning_pro_1797791456094.jpg',
  hvac: '/src/assets/images/cat_hvac_repair_1797791455471.jpg',
  hero: '/src/assets/images/hero_service_team_1797791454714.jpg',
};

export function CategoryPage({ slug }: { slug: string }) {
  const content = CATEGORY_PAGES[slug] || CATEGORY_PAGES.solar;
  const { user, navigate } = useApp();

  useDocumentSeo(
    `${content.name} Software – ServiceFlow Africa`,
    content.subtitle
  );

  useEffect(() => {
    trackConversionEvent('page_view', `/categories/${slug}`);
  }, [slug]);

  return (
    <div className="min-h-screen bg-white text-[#111c18]">
      <header className="sticky top-0 z-40 bg-white border-b border-[#dfe5e2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#52605b] hover:text-[#0f1f1b] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            All Categories
          </button>
          <span className="font-display font-extrabold text-base text-[#0f1f1b]">ServiceFlow Africa</span>
          <button type="button" onClick={() => navigate('/pricing')} className="text-sm font-semibold text-[#047857] hover:underline cursor-pointer">
            Pricing
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#047857] mb-3">{content.name}</p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#0f1f1b] leading-tight text-balance">
              {content.headline}
            </h1>
            <p className="text-base text-[#52605b] mt-4 leading-relaxed">{content.subtitle}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  trackConversionEvent('cta_click', `/categories/${slug}`, 'start');
                  navigate(user ? '/dashboard' : '/auth?mode=register');
                }}
                className={btnPrimary}
              >
                Start Managing My Business
                <ArrowRight className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => navigate('/pricing')} className={btnSecondary}>
                Compare Pricing
              </button>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="w-full h-full min-h-[260px] rounded-xl overflow-hidden border border-[#dfe5e2] bg-[#edf2ef]">
              <img
                src={IMAGES[content.imageKey]}
                alt={content.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-[#dfe5e2]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0f1f1b] mb-4">How teams use ServiceFlow</h2>
            <ul className="space-y-3 text-sm text-[#35443f]">
              {content.workflow.map((w) => (
                <li key={w} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-[#f7f9f8] border border-[#dfe5e2] rounded-xl p-6">
            <h2 className="font-display text-base font-bold text-[#0f1f1b] mb-3">Ready-to-publish booking services</h2>
            <ul className="space-y-2 text-sm text-[#52605b]">
              {content.recommendedServices.map((s) => (
                <li key={s} className="py-2 border-b border-[#dfe5e2] last:border-b-0 font-medium text-[#111c18]">{s}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="pt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#52605b]">
          <span className="font-semibold text-[#0f1f1b]">Explore other categories:</span>
          {Object.values(CATEGORY_PAGES).map((cat) => (
            <button
              key={cat.slug}
              type="button"
              onClick={() => navigate(`/categories/${cat.slug}`)}
              className="hover:text-[#047857] underline-offset-2 hover:underline cursor-pointer"
            >
              {cat.name}
            </button>
          ))}
        </section>
      </main>
    </div>
  );
}
