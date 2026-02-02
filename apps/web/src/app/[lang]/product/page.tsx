import { getTranslations } from '@/lib/i18n/server';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n/config';

export default async function ProductPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const locale = lang as Locale;
  const { t } = await getTranslations(locale);

  return (
    <div className="min-h-screen">
      {/* Hero Section - brand-900 background, white text */}
      <section className="relative py-20 px-4 sm:px-6 lg:px-8 bg-[var(--brand-900)] text-[var(--neutral-0)]">
        <div className="max-w-7xl mx-auto">
          <div className="text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-[var(--neutral-0)] mb-6">
              {t('product.title')}
            </h1>
            <p className="text-xl sm:text-2xl text-[var(--neutral-400)] mb-4 font-semibold">
              {t('product.hero')}
            </p>
            <p className="text-lg text-[var(--neutral-500)] max-w-3xl mx-auto mb-8 opacity-80">
              {t('product.subtitle')}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href={`/${locale}/register`}
                className="bg-[var(--brand-500)] hover:bg-[var(--brand-600)] hover:opacity-90 text-[var(--neutral-0)] px-8 py-4 text-lg rounded-lg font-semibold transition-all"
              >
                {t('cta.ready')}
              </Link>
              <Link
                href={`/${locale}/hoe-het-werkt`}
                className="border-2 border-[var(--neutral-0)] text-[var(--neutral-0)] hover:bg-[var(--neutral-0)] hover:text-[var(--brand-900)] px-8 py-4 text-lg rounded-lg font-semibold transition-all"
              >
                {t('howItWorks.title')}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Section - Light section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-[var(--neutral-0)]">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="text-5xl font-bold text-[var(--brand-500)] mb-2">
                {t('product.stats.videos')}
              </div>
              <div className="text-lg text-[var(--neutral-600)]">
                {t('product.stats.videosLabel')}
              </div>
            </div>
            <div className="text-center">
              <div className="text-5xl font-bold text-[var(--brand-500)] mb-2">
                {t('product.stats.time')}
              </div>
              <div className="text-lg text-[var(--neutral-600)]">
                {t('product.stats.timeLabel')}
              </div>
            </div>
            <div className="text-center">
              <div className="text-5xl font-bold text-[var(--brand-500)] mb-2">
                {t('product.stats.satisfaction')}
              </div>
              <div className="text-lg text-[var(--neutral-600)]">
                {t('product.stats.satisfactionLabel')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Preview - Light section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-[var(--neutral-50)]">
        <div className="max-w-7xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-[var(--brand-900)] mb-12">
            {t('howItWorks.title')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-[var(--neutral-0)] p-6 rounded-lg shadow-md border border-[var(--neutral-100)]">
              <div className="text-4xl font-bold text-[var(--brand-500)] mb-4">
                {t('howItWorks.step1.number')}
              </div>
              <h3 className="text-xl font-semibold mb-3 text-[var(--brand-900)]">
                {t('howItWorks.step1.title')}
              </h3>
              <p className="text-[var(--neutral-600)]">
                {t('howItWorks.step1.description')}
              </p>
            </div>
            <div className="bg-[var(--neutral-0)] p-6 rounded-lg shadow-md border border-[var(--neutral-100)]">
              <div className="text-4xl font-bold text-[var(--brand-500)] mb-4">
                {t('howItWorks.step2.number')}
              </div>
              <h3 className="text-xl font-semibold mb-3 text-[var(--brand-900)]">
                {t('howItWorks.step2.title')}
              </h3>
              <p className="text-[var(--neutral-600)]">
                {t('howItWorks.step2.description')}
              </p>
            </div>
            <div className="bg-[var(--neutral-0)] p-6 rounded-lg shadow-md border border-[var(--neutral-100)]">
              <div className="text-4xl font-bold text-[var(--brand-500)] mb-4">
                {t('howItWorks.step3.number')}
              </div>
              <h3 className="text-xl font-semibold mb-3 text-[var(--brand-900)]">
                {t('howItWorks.step3.title')}
              </h3>
              <p className="text-[var(--neutral-600)]">
                {t('howItWorks.step3.description')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA - brand-900 background */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[var(--brand-900)] text-[var(--neutral-0)]">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-[var(--neutral-0)] mb-4">
            {t('cta.ready')}
          </h2>
          <p className="text-lg text-[var(--neutral-500)] mb-8">
            {t('cta.join')}
          </p>
          <Link
            href={`/${locale}/register`}
            className="bg-[var(--brand-500)] hover:bg-[var(--brand-600)] hover:opacity-90 text-[var(--neutral-0)] px-8 py-4 text-lg rounded-lg font-semibold transition-all inline-block"
          >
            {t('cta.ready')}
          </Link>
          <p className="text-sm text-[var(--neutral-500)] mt-4">
            {t('cta.noCredit')}
          </p>
        </div>
      </section>
    </div>
  );
}
