/**
 * i18n config (shared between server/client)
 *
 * IMPORTANT: Keep this file free of any client-only exports ("use client") so it
 * can be safely imported from Server Components.
 */

export const defaultLocale = 'en' as const;
export const locales = ['en', 'nl', 'fr'] as const;
export type Locale = (typeof locales)[number];

export const localeNames: Record<Locale, string> = {
  en: 'English',
  nl: 'Nederlands',
  fr: 'Français',
};

export const localeFlags: Record<Locale, string> = {
  en: '🇬🇧',
  nl: '🇳🇱',
  fr: '🇫🇷',
};

export const localeNativeNames: Record<Locale, string> = {
  en: 'English',
  nl: 'Nederlands',
  fr: 'Français',
};

