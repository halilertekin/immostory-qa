import Link from 'next/link';
import Image from 'next/image';
import type { Locale } from '@/lib/i18n/config';
import { getTranslations } from '@/lib/i18n/server';

interface FooterProps {
  locale: Locale;
}

export async function Footer({ locale }: FooterProps) {
  const { t } = await getTranslations(locale);

  return (
    <>
      {/* CTA Section with Background - brand-900 */}
      <section className="relative py-20 px-4 sm:px-6 lg:px-8 overflow-hidden bg-[var(--brand-900)] text-[var(--neutral-0)]">
        {/* Background gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-br from-[var(--brand-800)] to-[var(--brand-950)]" />

        {/* Decorative circles */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-[var(--brand-500)] opacity-10 rounded-full blur-3xl -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-[var(--brand-500)] opacity-20 rounded-full blur-3xl translate-x-1/2 translate-y-1/2" />

        {/* Content */}
        <div className="relative max-w-4xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-[var(--neutral-0)] mb-4">
            {t('forAgents.story.title')}
          </h2>
          <p className="text-xl text-[var(--neutral-500)] mb-8 max-w-2xl mx-auto">
            {t('forAgents.story.description')}
          </p>
          <Link
            href={`/${locale}/register`}
            className="inline-block bg-[var(--brand-500)] hover:bg-[var(--brand-600)] hover:opacity-90 text-[var(--neutral-0)] px-8 py-4 rounded-lg font-semibold text-lg transition-colors shadow-xl"
          >
            {t('cta.ready')}
          </Link>
          <p className="text-sm text-[var(--neutral-500)] mt-4">
            {t('cta.noCredit')}
          </p>
        </div>
      </section>

      {/* Main Footer */}
      <footer className="py-12 border-t border-[var(--border)] bg-white dark:bg-[var(--trust-blue)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6">
            {/* Logo */}
            <div className="flex items-center gap-2">
              <Image
                src="/logo-dark-bg.png"
                alt="ImmoStory AI"
                width={32}
                height={32}
                style={{ width: 'auto', height: 'auto' }}
                className="dark:hidden"
              />
              <Image
                src="/logo-white-bg.png"
                alt="ImmoStory AI"
                width={32}
                height={32}
                style={{ width: 'auto', height: 'auto' }}
                className="hidden dark:block"
              />
              <span className="font-semibold text-[var(--foreground)]">ImmoStory AI</span>
            </div>

            {/* Navigation Links */}
            <div className="flex items-center gap-6 text-sm">
              <Link
                href={`/${locale}/terms`}
                className="text-[var(--neutral-500)] hover:text-[var(--brand-500)] transition-colors"
              >
                {t('legal.links.terms')}
              </Link>
              <Link
                href={`/${locale}/privacy`}
                className="text-[var(--neutral-500)] hover:text-[var(--brand-500)] transition-colors"
              >
                {t('legal.links.privacy')}
              </Link>
            </div>

            {/* Copyright */}
            <p className="text-sm text-[var(--text-secondary)]">
              © 2026 ImmoStory AI. Made with ❤️ in Belgium.
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
