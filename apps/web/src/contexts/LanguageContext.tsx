'use client';

/**
 * Language Context
 * Manages language state across the app
 */

import { createContext, useContext, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { type Locale, defaultLocale, locales } from '@/lib/i18n/config';

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  isRTL: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

// Export the context for use in other components (like i18n/client.ts)
export { LanguageContext };

interface LanguageProviderProps {
  children: ReactNode;
  initialLocale?: Locale;
}

export function LanguageProvider({ children, initialLocale = defaultLocale }: LanguageProviderProps) {
  const pathname = usePathname() ?? '';
  const router = useRouter();

  // URL is the source of truth: /en/*, /nl/*
  const routeSegment = pathname.split('/')[1] || '';
  const locale = locales.includes(routeSegment as Locale) ? (routeSegment as Locale) : initialLocale;

  const setLocale = (newLocale: Locale) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('immostory_locale', newLocale);
    }

    if (!pathname || pathname === '/') {
      router.push(`/${newLocale}`);
      return;
    }

    const parts = pathname.split('/');
    if (parts.length > 1 && locales.includes(parts[1] as Locale)) {
      parts[1] = newLocale;
      router.push(parts.join('/'));
      return;
    }

    // If locale segment isn't present, prepend it.
    router.push(`/${newLocale}${pathname.startsWith('/') ? pathname : `/${pathname}`}`);
  };

  const isRTL = false; // Neither en nor nl are RTL languages

  return (
    <LanguageContext.Provider value={{ locale, setLocale, isRTL }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    // During SSR or if context is not available, return default values
    return {
      locale: defaultLocale,
      setLocale: () => {},
      isRTL: false,
    };
  }
  return context;
}
