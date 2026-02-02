import { getTranslations } from '@/lib/i18n/server';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n/config';

export default async function ForAgentsPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const locale = lang as Locale;
  const { t } = await getTranslations(locale);

  return (
    <div className="min-h-screen">
      {/* Hero Section - brand-900 background */}
      <section className="relative py-20 px-4 sm:px-6 lg:px-8 bg-[var(--brand-900)] text-[var(--neutral-0)]">
        <div className="max-w-7xl mx-auto">
          <div className="text-center">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-[var(--neutral-0)] mb-6">
              {t('forAgents.title')}
            </h1>
            <p className="text-2xl text-[var(--brand-500)] font-semibold mb-4">
              {t('forAgents.subtitle')}
            </p>
            <p className="text-xl text-[var(--neutral-500)] max-w-3xl mx-auto">
              {t('forAgents.description')}
            </p>
          </div>
        </div>
      </section>

      {/* Benefits Grid */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[var(--neutral-0)]">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Benefit 1 */}
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/30 dark:to-blue-800/30 p-8 rounded-2xl">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0">
                  <div className="w-16 h-16 bg-blue-600 dark:bg-blue-700 rounded-xl flex items-center justify-center">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[var(--brand-900)] mb-3">
                    {t('forAgents.benefit1.title')}
                  </h3>
                  <p className="text-[var(--neutral-700)]">
                    {t('forAgents.benefit1.description')}
                  </p>
                </div>
              </div>
            </div>

            {/* Benefit 2 */}
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/30 dark:to-purple-800/30 p-8 rounded-2xl">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0">
                  <div className="w-16 h-16 bg-purple-600 dark:bg-purple-700 rounded-xl flex items-center justify-center">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[var(--brand-900)] mb-3">
                    {t('forAgents.benefit2.title')}
                  </h3>
                  <p className="text-[var(--neutral-700)]">
                    {t('forAgents.benefit2.description')}
                  </p>
                </div>
              </div>
            </div>

            {/* Benefit 3 */}
            <div className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/30 dark:to-green-800/30 p-8 rounded-2xl">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0">
                  <div className="w-16 h-16 bg-green-600 dark:bg-green-700 rounded-xl flex items-center justify-center">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </div>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[var(--brand-900)] mb-3">
                    {t('forAgents.benefit3.title')}
                  </h3>
                  <p className="text-[var(--neutral-700)]">
                    {t('forAgents.benefit3.description')}
                  </p>
                </div>
              </div>
            </div>

            {/* Benefit 4 */}
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-900/30 dark:to-orange-800/30 p-8 rounded-2xl">
              <div className="flex items-start gap-4">
                <div className="flex-shrink-0">
                  <div className="w-16 h-16 bg-orange-600 dark:bg-orange-700 rounded-xl flex items-center justify-center">
                    <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                  </div>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[var(--brand-900)] mb-3">
                    {t('forAgents.benefit4.title')}
                  </h3>
                  <p className="text-[var(--neutral-700)]">
                    {t('forAgents.benefit4.description')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Story Section - brand-900 background */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[var(--brand-900)] text-[var(--neutral-0)]">
        <div className="max-w-4xl mx-auto text-center">
          <div className="mb-12">
            <svg className="w-20 h-20 mx-auto text-[var(--brand-500)] mb-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <h2 className="text-3xl sm:text-4xl font-bold text-[var(--neutral-0)] mb-6">
              {t('forAgents.story.title')}
            </h2>
            <p className="text-xl text-[var(--neutral-500)] leading-relaxed">
              {t('forAgents.story.description')}
            </p>
          </div>

          {/* CTA Card */}
          <div className="bg-[var(--neutral-0)] rounded-2xl shadow-xl p-8">
            <h3 className="text-2xl font-bold text-[var(--brand-900)] mb-4">
              {t('cta.ready')}
            </h3>
            <p className="text-lg text-[var(--neutral-600)] mb-6">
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
        </div>
      </section>
    </div>
  );
}
