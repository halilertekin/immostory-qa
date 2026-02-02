'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { ThemeToggle } from './ThemeProvider';
import { LanguageSwitcher } from './i18n/LanguageSwitcher';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import type { Locale } from '@/lib/i18n/config';

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const { locale } = useLanguage();
  const [productDropdownOpen, setProductDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileProductDropdownOpen, setMobileProductDropdownOpen] = useState(false);
  const dropdownTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Close dropdown with delay to prevent accidental closing
  const closeDropdownWithDelay = () => {
    if (dropdownTimerRef.current) {
      clearTimeout(dropdownTimerRef.current);
    }
    dropdownTimerRef.current = setTimeout(() => {
      setProductDropdownOpen(false);
    }, 150);
  };

  const keepDropdownOpen = () => {
    if (dropdownTimerRef.current) {
      clearTimeout(dropdownTimerRef.current);
      dropdownTimerRef.current = null;
    }
  };

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (dropdownTimerRef.current) {
        clearTimeout(dropdownTimerRef.current);
      }
    };
  }, []);

  // Get current locale from pathname
  const currentLocale = (pathname.split('/')[1] || locale) as Locale;

  // Get translations for auth buttons based on locale
  const getAuthLabel = (key: 'login' | 'register' | 'logout') => {
    const labels: Record<typeof key, Record<Locale, string>> = {
      login: { en: 'Login', nl: 'Inloggen', fr: 'Se connecter' },
      register: { en: 'Get Started', nl: 'Start Gratis', fr: 'Commencer' },
      logout: { en: 'Logout', nl: 'Uitloggen', fr: 'Se déconnecter' },
    };
    return labels[key]?.[currentLocale] || key;
  };

  // Get translations for nav items based on locale
  const getNavLabel = (key: string) => {
    const labels: Record<string, Record<Locale, string>> = {
      home: { en: 'Home', nl: 'Startpagina', fr: 'Accueil' },
      product: { en: 'Product', nl: 'Product', fr: 'Produit' },
      howItWorks: { en: 'How it works', nl: 'Hoe het werkt', fr: 'Comment ça marche' },
      pricing: { en: 'Pricing', nl: 'Prijzen', fr: 'Tarifs' },
      forAgents: { en: 'For agents', nl: 'Voor makelaars', fr: 'Pour les agents' },
      dashboard: { en: 'Dashboard', nl: 'Dashboard', fr: 'Tableau de bord' },
      admin: { en: 'Admin', nl: 'Beheer', fr: 'Admin' },
      listings: { en: 'Listings', nl: 'Pandlijst', fr: 'Annonces' },
      jobs: { en: 'Jobs', nl: 'Taken', fr: 'Tâches' },
      videos: { en: 'Videos', nl: 'Video\'s', fr: 'Vidéos' },
      social: { en: 'Social', nl: 'Social', fr: 'Réseaux sociaux' },
    };
    return labels[key]?.[currentLocale] || key;
  };

  // Product dropdown menu items
  const productDropdownItems = [
    { href: `/${currentLocale}/product`, label: getNavLabel('product') },
    { href: `/${currentLocale}/hoe-het-werkt`, label: getNavLabel('howItWorks') },
    { href: `/${currentLocale}/prijzen`, label: getNavLabel('pricing') },
    { href: `/${currentLocale}/voor-makelaars`, label: getNavLabel('forAgents') },
  ];

  const navItems = [
    ...(user ? [{ href: `/${currentLocale}/dashboard`, label: getNavLabel('dashboard') }] : []),
    ...(user?.role === 'superadmin' ? [{ href: `/${currentLocale}/admin`, label: getNavLabel('admin') }] : []),
    ...(user ? [{ href: `/${currentLocale}/listings`, label: getNavLabel('listings') }] : []),
    ...(user ? [
      { href: `/${currentLocale}/social`, label: getNavLabel('social') },
    ] : []),
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[var(--border)] bg-[var(--background)]/80 backdrop-blur-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href={`/${currentLocale}`} className="flex items-center gap-2">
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
            <span className="text-xl font-bold text-[var(--foreground)]">ImmoStory AI</span>
          </Link>

          {/* Navigation */}
          <nav className="hidden md:flex items-center gap-6">
            {/* Guest users - show all marketing pages as separate links */}
            {!user && productDropdownItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${pathname.startsWith(item.href)
                  ? 'text-[var(--foreground)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                  } transition-colors font-medium`}
              >
                {item.label}
              </Link>
            ))}

            {/* Logged in users - Product Dropdown */}
            {user && (
              <div
                className="relative"
                onMouseEnter={() => setProductDropdownOpen(true)}
                onMouseLeave={closeDropdownWithDelay}
              >
                <button
                  className={`${productDropdownOpen || productDropdownItems.some(item => pathname.startsWith(item.href))
                    ? 'text-[var(--foreground)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                    } transition-colors font-medium flex items-center gap-1`}
                >
                  {getNavLabel('product')}
                  <svg
                    className={`w-4 h-4 transition-transform ${productDropdownOpen ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {/* Dropdown Menu */}
                {productDropdownOpen && (
                  <div
                    className="absolute top-full left-0 mt-2 w-56 bg-[var(--background)] border border-[var(--border)] rounded-lg shadow-lg overflow-hidden"
                    onMouseEnter={keepDropdownOpen}
                  >
                    {productDropdownItems.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`${pathname.startsWith(item.href)
                          ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]'
                          } block px-4 py-2.5 text-sm transition-colors`}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Regular Nav Items */}
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`${pathname.startsWith(item.href)
                  ? 'text-[var(--foreground)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                  } transition-colors font-medium`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Right side */}
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <ThemeToggle />

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg hover:bg-[var(--muted)] transition-colors"
              aria-label="Toggle menu"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>

            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-sm text-[var(--text-secondary)] hidden sm:inline">{user.email}</span>
                <button
                  onClick={logout}
                  className="btn-ghost text-sm"
                >
                  {getAuthLabel('logout')}
                </button>
              </div>
            ) : (
              <>
                <Link href={`/${currentLocale}/login`} className="btn-ghost text-sm hidden sm:inline-flex">
                  {getAuthLabel('login')}
                </Link>
                <Link href={`/${currentLocale}/register`} className="btn-primary text-sm">
                  {getAuthLabel('register')}
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[var(--border)] bg-[var(--background)]">
            <div className="px-4 py-4 space-y-3">
              {/* Guest users - show all marketing pages as separate links */}
              {!user && productDropdownItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`${
                    pathname.startsWith(item.href)
                      ? 'text-[var(--brand-500)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                  } block py-2 font-medium transition-colors`}
                >
                  {item.label}
                </Link>
              ))}

              {/* Logged in users - Product Dropdown - Mobile */}
              {user && (
                <div>
                  <button
                    onClick={() => setMobileProductDropdownOpen(!mobileProductDropdownOpen)}
                    className={`${
                      mobileProductDropdownOpen || productDropdownItems.some(item => pathname.startsWith(item.href))
                        ? 'text-[var(--foreground)]'
                        : 'text-[var(--text-secondary)]'
                    } w-full text-left font-medium flex items-center justify-between py-2`}
                  >
                    {getNavLabel('product')}
                    <svg
                      className={`w-4 h-4 transition-transform ${mobileProductDropdownOpen ? 'rotate-180' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {mobileProductDropdownOpen && (
                    <div className="ml-4 mt-2 space-y-1">
                      {productDropdownItems.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`${
                            pathname.startsWith(item.href)
                              ? 'text-[var(--brand-500)] font-medium'
                              : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                          } block py-2 text-sm transition-colors`}
                        >
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Regular Nav Items - Mobile */}
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`${
                    pathname.startsWith(item.href)
                      ? 'text-[var(--brand-500)] font-medium'
                      : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                  } block py-2 font-medium transition-colors`}
                >
                  {item.label}
                </Link>
              ))}

              {/* Mobile auth buttons */}
              {!user && (
                <div className="pt-4 space-y-2 border-t border-[var(--border)]">
                  <Link
                    href={`/${currentLocale}/login`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn-ghost w-full text-center"
                  >
                    {getAuthLabel('login')}
                  </Link>
                  <Link
                    href={`/${currentLocale}/register`}
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn-primary w-full text-center"
                  >
                    {getAuthLabel('register')}
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
