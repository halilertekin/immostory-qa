import Link from 'next/link';
import type { Locale } from '@/lib/i18n/config';
import { getTranslations } from '@/lib/i18n/server';

interface HomePageProps {
  params: Promise<{ lang: string }>;
}

export default async function HomePage({ params }: HomePageProps) {
  const { lang } = await params;
  const locale = lang as Locale;
  const { t } = await getTranslations(locale);

  // Feature data with translations
  const features = [
    {
      icon: '🔍',
      title: t('home.features.smartScraping.title'),
      description: t('home.features.smartScraping.description'),
    },
    {
      icon: '🎬',
      title: t('home.features.aiVideoGeneration.title'),
      description: t('home.features.aiVideoGeneration.description'),
    },
    {
      icon: '📱',
      title: t('home.features.socialAutomation.title'),
      description: t('home.features.socialAutomation.description'),
    },
    {
      icon: '📊',
      title: t('home.features.analytics.title'),
      description: t('home.features.analytics.description'),
    },
  ];

  // Stats data with translations
  const stats = [
    { value: '10K+', label: t('home.stats.listingsProcessed') },
    { value: '5K+', label: t('home.stats.videosCreated') },
    { value: '50+', label: t('home.stats.agenciesTrustUs') },
    { value: '99%', label: t('home.stats.uptime') },
  ];

  return (
    <main className="min-h-screen bg-[var(--background)]">
        {/* Hero Section */}
        <section className="relative overflow-hidden">
          {/* Background gradient */}
          <div className="absolute inset-0 bg-gradient-to-br from-purple-500/10 via-transparent to-pink-500/10 dark:from-purple-500/5 dark:to-pink-500/5" />
          
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 md:py-32">
            <div className="text-center max-w-3xl mx-auto">
              {/* Badge */}
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-100 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/20 mb-8">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span className="text-sm font-medium text-purple-700 dark:text-purple-300">
                  {t('home.badge.text')}
                </span>
              </div>

              {/* Headline */}
              <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-[var(--foreground)] mb-6">
                {t('home.heroTitle')}
              </h1>

              {/* Subtitle */}
              <p className="text-lg md:text-xl text-[var(--text-secondary)] mb-8 max-w-2xl mx-auto">
                {t('home.heroSubtitle')}
              </p>

              {/* CTA Buttons */}
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  href={`/${locale}/listings`}
                  className="inline-flex items-center justify-center px-6 py-3 text-base font-semibold text-white bg-gradient-to-r from-purple-600 to-pink-600 rounded-lg hover:from-purple-700 hover:to-pink-700 transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
                >
                  {t('home.cta.primary')}
                  <svg className="ml-2 w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Link>
                <Link
                  href="#features"
                  className="inline-flex items-center justify-center px-6 py-3 text-base font-semibold text-[var(--foreground)] bg-[var(--surface)] border border-[var(--border)] rounded-lg hover:bg-[var(--surface-hover)] transition-all"
                >
                  {t('home.cta.secondary')}
                </Link>
              </div>
            </div>

            {/* Hero Image/Preview */}
            <div className="mt-16 relative">
              <div className="aspect-video max-w-4xl mx-auto rounded-xl bg-gradient-to-br from-purple-100 to-pink-100 dark:from-gray-800 dark:to-gray-900 border border-[var(--border)] overflow-hidden shadow-2xl">
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-center p-8">
                    <div className="w-16 h-16 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 flex items-center justify-center mx-auto mb-4">
                      <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </div>
                    <p className="text-[var(--text-secondary)]">{t('home.videoPreview.text')}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Stats Section */}
        <section className="py-16 border-y border-[var(--border)] bg-[var(--surface)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
              {stats.map((stat) => (
                <div key={stat.label} className="text-center">
                  <div className="text-3xl md:text-4xl font-bold text-[var(--foreground)] mb-1">
                    {stat.value}
                  </div>
                  <div className="text-sm text-[var(--text-secondary)]">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold text-[var(--foreground)] mb-4">
                {t('home.features.title')}
              </h2>
              <p className="text-lg text-[var(--text-secondary)] max-w-2xl mx-auto">
                {t('home.features.subtitle')}
              </p>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {features.map((feature) => (
                <div
                  key={feature.title}
                  className="card p-6 hover:border-purple-500/50 dark:hover:border-purple-500/30 transition-colors"
                >
                  <div className="text-4xl mb-4">{feature.icon}</div>
                  <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">
                    {feature.title}
                  </h3>
                  <p className="text-[var(--text-secondary)] text-sm">
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="py-24 bg-gradient-to-br from-purple-600 to-pink-600">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              {t('home.finalCta.title')}
            </h2>
            <p className="text-lg text-purple-100 mb-8 max-w-2xl mx-auto">
              {t('home.finalCta.subtitle')}
            </p>
            <Link
              href={`/${locale}/register`}
              className="inline-flex items-center justify-center px-8 py-4 text-lg font-semibold text-purple-600 bg-white rounded-lg hover:bg-purple-50 transition-all shadow-lg"
            >
              {t('home.finalCta.button')}
            </Link>
          </div>
        </section>

      </main>
  );
}
