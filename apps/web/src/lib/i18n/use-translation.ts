'use client';

/**
 * useTranslation Hook
 * Client-side hook for accessing translations
 * Works with the existing LanguageContext
 */

import { useMemo } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { type Locale } from '@/lib/i18n';

// Import translations statically for better bundle
import enTranslations from '@/lib/i18n/en.json';
import nlTranslations from '@/lib/i18n/nl.json';
import frTranslations from '@/lib/i18n/fr.json';

export type TranslationFunction = (
  key: string,
  params?: Record<string, string | number>
) => string;

export interface UseTranslationReturn {
  t: TranslationFunction;
  locale: Locale;
}

type TranslationDictionary = Record<string, unknown>;

// Static translations map - no async loading needed
const staticTranslations: Record<Locale, TranslationDictionary> = {
  en: enTranslations,
  nl: nlTranslations,
  fr: frTranslations,
};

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
 * Custom hook for translations
 * Uses statically imported translations for immediate availability
 */
export function useTranslation(namespace?: string): UseTranslationReturn {
  const { locale } = useLanguage();

  const t = useMemo(
    () =>
      (key: string, params?: Record<string, string | number>): string => {
        const translations = staticTranslations[locale] || staticTranslations.en;

        // If namespace is provided, prepend it to the key
        const fullKey = namespace ? `${namespace}.${key}` : key;
        const keys = fullKey.split('.');
        const value = getNestedValue(translations, keys);

        if (typeof value !== 'string') {
          return fullKey;
        }

        // Handle interpolation: {{variable}}
        if (params) {
          return value.replace(/\{\{(\w+)\}\}/g, (match, paramKey) => {
            return params[paramKey]?.toString() || match;
          });
        }

        return value;
      },
    [locale, namespace]
  );

  return { t, locale };
}
