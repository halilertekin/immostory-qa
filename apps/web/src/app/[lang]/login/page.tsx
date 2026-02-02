'use client';

/**
 * Login Page
 * User authentication with email and password
 */

import { useState, FormEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';

// Force client-side rendering to avoid SSR issues with context
export const dynamic = 'force-dynamic';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/lib/i18n/client';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n';

import { toast } from 'sonner';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const locale = (pathname.split('/')[1] || 'en') as Locale;
  const { t } = useTranslation('auth');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);

    // Basic Validation
    if (!email || !password) {
      toast.error(t('loginFailed'), {
        description: t('validation.required')
      });
      setLoading(false);
      return;
    }

    try {
      await login(email, password);
      toast.success(t('signIn'), {
        description: 'Successfully logged in'
      });
      // Redirect to listings page after successful login
      router.push(`/${locale}/listings`);
    } catch (err) {
      let errorMessage = t('loginFailed');
      let errorDescription = '';
      
      if (err instanceof Error) {
        const errorMsg = err.message;
        
        // Network errors
        if (
          errorMsg.includes('Unable to connect') ||
          errorMsg.includes('Network error') ||
          errorMsg.includes('Failed to fetch') ||
          errorMsg.includes('Network request failed')
        ) {
          errorDescription = 'Unable to connect to server. Please check your internet connection or try again later.';
        }
        // API errors (JSON string format)
        else if (errorMsg.includes('statusCode') || errorMsg.startsWith('{')) {
          try {
            const apiError = JSON.parse(errorMsg);
            if (apiError.statusCode === 401 || errorMsg.includes('Unauthorized')) {
              errorDescription = 'Invalid email or password. Please check your credentials.';
            } else if (apiError.statusCode === 400) {
              errorDescription = apiError.message || 'Invalid request. Please check your input.';
            } else if (apiError.statusCode >= 500) {
              errorDescription = 'Server error. Please try again later.';
            } else {
              errorDescription = apiError.message || 'An error occurred. Please try again.';
            }
          } catch {
            // If parsing fails, use the message as-is
            if (errorMsg.includes('Unauthorized')) {
              errorDescription = 'Invalid email or password. Please check your credentials.';
            } else {
              errorDescription = errorMsg;
            }
          }
        }
        // Unauthorized (plain text)
        else if (errorMsg.includes('Unauthorized')) {
          errorDescription = 'Invalid email or password. Please check your credentials.';
        }
        // Other errors
        else {
          errorDescription = errorMsg;
        }
      }
      
      toast.error(errorMessage, {
        description: errorDescription || t('loginFailed'),
        duration: 5000,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-12 bg-gradient-to-br from-purple-500/10 via-transparent to-pink-500/10 dark:from-purple-500/5 dark:to-pink-500/5">
      <div className="max-w-md w-full">
        {/* Card */}
        <div className="card p-8 space-y-6">
          {/* Header */}
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 mb-4">
              <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4 4m-4-4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-[var(--foreground)]">
              {t('signIn')}
            </h1>
            <p className="text-[var(--text-secondary)]">
              {t('signInSubtitle')}
            </p>
          </div>

          {/* Error Message */}
          {/* Error display removed in favor of Toast */}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[var(--foreground)] mb-2">
                {t('email')}
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 transition-all"
                placeholder={t('emailPlaceholder')}
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-[var(--foreground)] mb-2">
                {t('password')}
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 bg-[var(--var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 transition-all"
                placeholder={t('passwordPlaceholder')}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
            >
              {loading ? (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>{t('signingIn')}</span>
                </>
              ) : (
                <>
                  <span>{t('signIn')}</span>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </>
              )}
            </button>
          </form>

          {/* Footer */}
          <p className="text-center text-sm text-[var(--text-secondary)]">
            {t('noAccount')}{' '}
            <Link
              href={`/${locale}/register`}
              className="font-medium text-purple-600 hover:text-purple-500 dark:text-purple-400 dark:hover:text-purple-300"
            >
              {t('registerNow')}
            </Link>
          </p>
        </div>

        {/* Back to Home */}
        <div className="text-center">
          <Link
            href={`/${locale}`}
            className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            {t('back') || 'Back'}
          </Link>
        </div>
      </div>
    </main>
  );
}
