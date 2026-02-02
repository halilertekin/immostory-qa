/**
 * Server-side Translation Functions
 * Use these in Server Components only
 * NO 'use client' directive - this is intentional
 */

import type { Locale } from '@/lib/i18n/config';
 
async function loadTranslations(locale: Locale) {
  if (locale === 'en') {
    const en = await import('@/lib/i18n/en.json');
    return en.default;
  }
  if (locale === 'nl') {
    const nl = await import('@/lib/i18n/nl.json');
    return nl.default;
  }
  if (locale === 'fr') {
    const fr = await import('@/lib/i18n/fr.json');
    return fr.default;
  }
  // Fallback to English
  const en = await import('@/lib/i18n/en.json');
  return en.default;
}

export type ServerTranslationFunction = (
  key: string,
  params?: Record<string, string | number>
) => string;

export interface GetTranslationsReturn {
  t: ServerTranslationFunction;
  locale: Locale;
}

/**
 * Server-side translation function
 * Use this in Server Components to get translations
 *
 * @example
 * ```tsx
 * // In a Server Component
 * import { getTranslations } from '@/lib/i18n/server';
 *
 * export default async function Page({ params }: { params: { lang: string } }) {
 *   const { t } = await getTranslations(params.lang as Locale);
 *   return <h1>{t('page.title')}</h1>;
 * }
 * ```
 */
export async function getTranslations(locale: Locale): Promise<GetTranslationsReturn> {
  const translations = await loadTranslations(locale);

  const t: ServerTranslationFunction = (
    key: string,
    params?: Record<string, string | number>
  ): string => {
    const keys = key.split('.');
    let value: unknown = translations;

    for (const k of keys) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return key;
      }

      const record = value as Record<string, unknown>;
      if (k in record) {
        value = record[k];
      } else {
        // Return key if translation not found
        return key;
      }
    }

    if (typeof value !== 'string') {
      return key;
    }

    // Handle interpolation: {{variable}}
    if (params) {
      return value.replace(/\{\{(\w+)\}\}/g, (match, paramKey) => {
        return params[paramKey]?.toString() || match;
      });
    }

    return value;
  };

  return { t, locale };
}
