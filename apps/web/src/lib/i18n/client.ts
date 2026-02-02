/**
 * Client-side i18n hook
 * Provides translation function for client components
 * Re-exports from use-translation for backward compatibility
 */

'use client';

export { useTranslation } from './use-translation';
export type { TranslationFunction, UseTranslationReturn } from './use-translation';
