import { getTranslations } from '@/lib/i18n/server';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n/config';

export default async function PricingPage({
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
              {t('pricing.title')}
            </h1>
            <p className="text-xl text-[var(--neutral-500)] max-w-3xl mx-auto">
              {t('pricing.subtitle')}
            </p>
          </div>
        </div>
      </section>

      {/* Pricing Cards - Light section */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[var(--neutral-0)]">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Starter Plan */}
            <div className="bg-[var(--neutral-0)] rounded-2xl shadow-xl p-8 border border-[var(--neutral-200)] flex flex-col">
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-[var(--brand-900)] mb-2">
                  {t('pricing.starter.name')}
                </h3>
                <p className="text-[var(--neutral-600)] mb-4">
                  {t('pricing.starter.tagline')}
                </p>
                <div className="text-4xl font-bold text-[var(--brand-900)] mb-2">
                  {t('pricing.starter.price')}
                </div>
              </div>
              <ul className="space-y-4 mb-8 flex-1">
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-[var(--brand-500)] mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[var(--neutral-700)]">10 videos per month</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-[var(--brand-500)] mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[var(--neutral-700)]">HD quality (1080p)</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-[var(--brand-500)] mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[var(--neutral-700)]">Standard templates</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-[var(--brand-500)] mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-[var(--neutral-700)]">Email support</span>
                </li>
              </ul>
              <Link
                href={`/${locale}/register`}
                className="btn-secondary w-full text-center py-3 px-6 rounded-lg font-semibold transition-colors"
              >
                {t('cta.ready')}
              </Link>
            </div>

            {/* Professional Plan */}
            <div className="bg-gradient-to-b from-blue-600 to-blue-700 dark:from-blue-700 dark:to-blue-800 rounded-2xl shadow-xl p-8 border-2 border-blue-500 dark:border-blue-600 flex flex-col relative">
              {t('pricing.professional.badge') && (
                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                  <span className="bg-yellow-400 text-yellow-900 px-4 py-1 rounded-full text-sm font-bold">
                    {t('pricing.professional.badge')}
                  </span>
                </div>
              )}
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-white mb-2">
                  {t('pricing.professional.name')}
                </h3>
                <p className="text-blue-100 mb-4">
                  {t('pricing.professional.tagline')}
                </p>
                <div className="text-4xl font-bold text-white mb-2">
                  {t('pricing.professional.price')}
                </div>
              </div>
              <ul className="space-y-4 mb-8 flex-1">
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-yellow-400 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-white">50 videos per month</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-yellow-400 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-white">4K quality</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-yellow-400 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-white">Custom branding</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-yellow-400 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-white">Priority support</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-yellow-400 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-white">Social media formats</span>
                </li>
              </ul>
              <Link
                href={`/${locale}/register`}
                className="btn-primary w-full text-center py-3 px-6 rounded-lg font-semibold bg-white text-blue-600 hover:bg-gray-100 transition-colors"
              >
                {t('cta.ready')}
              </Link>
            </div>

            {/* Enterprise Plan */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 border border-gray-200 dark:border-gray-700 flex flex-col">
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                  {t('pricing.enterprise.name')}
                </h3>
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  {t('pricing.enterprise.tagline')}
                </p>
                <div className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
                  {t('pricing.enterprise.price')}
                </div>
              </div>
              <ul className="space-y-4 mb-8 flex-1">
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-gray-700 dark:text-gray-300">Unlimited videos</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-gray-700 dark:text-gray-300">Dedicated account manager</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-gray-700 dark:text-gray-300">API access</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-gray-700 dark:text-gray-300">Custom integrations</span>
                </li>
                <li className="flex items-start">
                  <svg className="w-6 h-6 text-green-500 mr-3 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  <span className="text-gray-700 dark:text-gray-300">SLA guarantee</span>
                </li>
              </ul>
              <Link
                href={`/${locale}/register`}
                className="btn-secondary w-full text-center py-3 px-6 rounded-lg font-semibold transition-colors"
              >
                {t('cta.ready')}
              </Link>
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
