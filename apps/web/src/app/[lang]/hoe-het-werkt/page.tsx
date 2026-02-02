import { getTranslations } from '@/lib/i18n/server';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n/config';

export default async function HowItWorksPage({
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
              {t('howItWorks.title')}
            </h1>
            <p className="text-xl text-[var(--neutral-500)] max-w-3xl mx-auto opacity-80">
              {t('howItWorks.subtitle')}
            </p>
          </div>
        </div>
      </section>

      {/* Steps Section - Light section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[var(--neutral-0)]">
        <div className="max-w-7xl mx-auto">
          <div className="space-y-16">
            {/* Step 1 */}
            <div className="flex flex-col md:flex-row items-center gap-8">
              <div className="flex-1">
                <div className="text-6xl font-bold text-[var(--brand-500)] mb-4">
                  {t('howItWorks.step1.number')}
                </div>
                <h2 className="text-3xl font-bold text-[var(--brand-900)] mb-4">
                  {t('howItWorks.step1.title')}
                </h2>
                <p className="text-lg text-[var(--neutral-600)]">
                  {t('howItWorks.step1.description')}
                </p>
              </div>
              <div className="flex-1 bg-gradient-to-br from-[var(--neutral-50)] to-[var(--neutral-100)] rounded-2xl p-8 min-h-[300px] flex items-center justify-center border border-[var(--neutral-100)]">
                <div className="text-center">
                  <svg className="w-24 h-24 mx-auto text-[var(--brand-500)] mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                  </svg>
                  <p className="text-[var(--brand-900)] font-semibold">
                    Immoweb • Zimmo • Immoscoop
                  </p>
                </div>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex flex-col md:flex-row-reverse items-center gap-8">
              <div className="flex-1">
                <div className="text-6xl font-bold text-[var(--brand-500)] mb-4">
                  {t('howItWorks.step2.number')}
                </div>
                <h2 className="text-3xl font-bold text-[var(--brand-900)] mb-4">
                  {t('howItWorks.step2.title')}
                </h2>
                <p className="text-lg text-[var(--neutral-600)]">
                  {t('howItWorks.step2.description')}
                </p>
              </div>
              <div className="flex-1 bg-gradient-to-br from-[var(--neutral-50)] to-[var(--neutral-100)] rounded-2xl p-8 min-h-[300px] flex items-center justify-center border border-[var(--neutral-100)]">
                <div className="text-center">
                  <svg className="w-24 h-24 mx-auto text-[var(--brand-500)] mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  <p className="text-[var(--brand-900)] font-semibold">
                    AI • Story • Voice • Video
                  </p>
                </div>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex flex-col md:flex-row items-center gap-8">
              <div className="flex-1">
                <div className="text-6xl font-bold text-[var(--brand-500)] mb-4">
                  {t('howItWorks.step3.number')}
                </div>
                <h2 className="text-3xl font-bold text-[var(--brand-900)] mb-4">
                  {t('howItWorks.step3.title')}
                </h2>
                <p className="text-lg text-[var(--neutral-600)]">
                  {t('howItWorks.step3.description')}
                </p>
              </div>
              <div className="flex-1 bg-gradient-to-br from-[var(--neutral-50)] to-[var(--neutral-100)] rounded-2xl p-8 min-h-[300px] flex items-center justify-center border border-[var(--neutral-100)]">
                <div className="text-center">
                  <svg className="w-24 h-24 mx-auto text-[var(--brand-500)] mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                  </svg>
                  <p className="text-[var(--brand-900)] font-semibold">
                    Instagram • TikTok • YouTube
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section - brand-900 background */}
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
