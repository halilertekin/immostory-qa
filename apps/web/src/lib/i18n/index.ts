/**
 * i18n Configuration and Utilities
 * Supports English (default), Dutch, and French
 */

// Re-export from config
export { defaultLocale, locales, localeNames, localeFlags, localeNativeNames, type Locale } from './config';

// Client-side hook (use in Client Components)
export { useTranslation } from './use-translation';
export type { TranslationFunction, UseTranslationReturn } from './use-translation';

// Server-side function (use in Server Components)
export { getTranslations } from './server';
export type { ServerTranslationFunction, GetTranslationsReturn } from './server';

import type { Locale } from './config';

type TranslationDictionary = Record<string, unknown>;

// Load translations
const loadTranslations = async (locale: Locale) => {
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
  // Fallback to default locale if translation not found
  const en = await import('@/lib/i18n/en.json');
  return en.default;
};

// Translation cache
const translationsCache: Record<Locale, TranslationDictionary> = {
  en: {},
  nl: {},
  fr: {},
};

// Initialize translations (server-side)
export async function initTranslations(locale: Locale) {
  if (Object.keys(translationsCache[locale] ?? {}).length === 0) {
    translationsCache[locale] = (await loadTranslations(locale)) as TranslationDictionary;
  }
  return translationsCache[locale];
}

// Client-side translation function
let clientTranslations: TranslationDictionary = {};

export function setClientTranslations(translations: TranslationDictionary) {
  clientTranslations = translations;
}

function getNestedValue(obj: unknown, keys: string[]): unknown {
  let value: unknown = obj;
  for (const k of keys) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const record = value as Record<string, unknown>;
    if (!(k in record)) return undefined;
    value = record[k];
  }
  return value;
}

/**
 * Simple translation function with interpolation support
 * @param key Translation key in dot notation (e.g., 'common.loading')
 * @param params Optional parameters for interpolation
 * @returns Translated string
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const keys = key.split('.');
  const value = getNestedValue(clientTranslations, keys);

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
}

/**
 * Get localized property type name
 */
export function getPropertyType(type: string, _locale: Locale): string {
  return type; // Fallback
}

/**
 * Get localized video status name
 */
export function getVideoStatus(status: string, _locale: Locale): string {
  return status; // Fallback
}

/**
 * Format number according to locale
 */
export function formatNumber(num: number, locale: Locale): string {
  const localeMap: Record<Locale, string> = {
    en: 'en-US',
    nl: 'nl-BE',
    fr: 'fr-BE',
  };
  return new Intl.NumberFormat(localeMap[locale]).format(num);
}

/**
 * Format currency according to locale
 */
export function formatCurrency(
  amount: number,
  locale: Locale,
  currency: string = 'EUR'
): string {
  const localeMap: Record<Locale, string> = {
    en: 'en-US',
    nl: 'nl-BE',
    fr: 'fr-BE',
  };
  return new Intl.NumberFormat(localeMap[locale], {
    style: 'currency',
    currency,
  }).format(amount);
}
