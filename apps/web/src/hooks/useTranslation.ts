'use client';

/**
 * useTranslation Hook
 * Provides translation functionality with client-side locale support
 */

import { useLanguage } from '@/contexts/LanguageContext';
import { useEffect, useState } from 'react';

type Translations = Record<string, unknown>;

export function useTranslation() {
  const { locale } = useLanguage();
  const [translations, setTranslations] = useState<Translations>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTranslations() {
      setLoading(true);
      try {
        const translationsModule = await import(`@/lib/i18n/${locale}.json`);
        setTranslations(translationsModule.default);
      } catch (error) {
        console.error(`Failed to load translations for locale: ${locale}`, error);
        // Fallback to English
        const fallbackModule = await import(`@/lib/i18n/en.json`);
        setTranslations(fallbackModule.default);
      } finally {
        setLoading(false);
      }
    }

    loadTranslations();
  }, [locale]);

  /**
   * Translation function with interpolation support
   * @param key Translation key in dot notation (e.g., 'common.loading')
   * @param params Optional parameters for interpolation
   * @returns Translated string
   */
  const t = (key: string, params?: Record<string, string | number>): string => {
    if (loading) return key;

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

  return {
    t,
    locale,
    isLoading: loading,
  };
}
