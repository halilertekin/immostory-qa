'use client';

/**
 * Register Page
 * New user registration with name, email, and password
 */

import { useState, FormEvent } from 'react';
import { usePathname } from 'next/navigation';

// Force client-side rendering to avoid SSR issues with context
export const dynamic = 'force-dynamic';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/lib/i18n/client';
import Link from 'next/link';
import type { Locale } from '@/lib/i18n';

import { toast } from 'sonner';

export default function RegisterPage() {
  const { register } = useAuth();
  const pathname = usePathname();
  const locale = (pathname.split('/')[1] || 'en') as Locale;
  const { t } = useTranslation('auth');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Basic Validation
    if (!name || !email || !password || !confirmPassword) {
      toast.error(t('registerFailed'), {
        description: t('validation.required')
      });
      return;
    }

    // Validate passwords match
    if (password !== confirmPassword) {
      toast.error(t('passwordMismatch'));
      return;
    }

    // Validate password strength
    if (password.length < 8) {
      toast.error(t('passwordTooShort'));
      return;
    }

    if (!acceptedLegal) {
      toast.error(t('mustAcceptLegal'));
      return;
    }

    setLoading(true);

    try {
      await register({
        name,
        email,
        password,
        termsAccepted: acceptedLegal,
        privacyAccepted: acceptedLegal,
      });
      toast.success(t('signUp'), {
        description: 'Account created successfully'
      });
      // AuthContext will handle user state update
    } catch (err) {
      let errorMessage = t('registerFailed');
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
            if (apiError.statusCode === 400) {
              errorDescription = apiError.message || 'Invalid input. Please check your information.';
            } else if (apiError.statusCode === 409) {
              errorDescription = 'An account with this email already exists. Please use a different email or try logging in.';
            } else if (apiError.statusCode >= 500) {
              errorDescription = 'Server error. Please try again later.';
            } else {
              errorDescription = apiError.message || 'An error occurred. Please try again.';
            }
          } catch {
            // If parsing fails, use the message as-is
            errorDescription = errorMsg;
          }
        }
        // Other errors
        else {
          errorDescription = errorMsg;
        }
      }
      
      toast.error(errorMessage, {
        description: errorDescription || t('registerFailed'),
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
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v-6m0 6h-9m5 0h9M9 16.5V9H9m0 0l3-3m-3 3h12m-1 0h-3m-3 0h3" />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-[var(--foreground)]">
              {t('signUp')}
            </h1>
            <p className="text-[var(--text-secondary)]">
              {t('signUpSubtitle')}
            </p>
          </div>

          {/* Error Message */}
          {/* Error display removed in favor of Toast */}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-[var(--foreground)] mb-2">
                {t('fullName')}
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 transition-all"
                placeholder="John Doe"
              />
            </div>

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
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 bg-[var(--var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 transition-all"
                placeholder={t('passwordPlaceholder')}
              />
            </div>

            <div>
              <label htmlFor="confirm-password" className="block text-sm font-medium text-[var(--foreground)] mb-2">
                {t('confirmPassword')}
              </label>
              <input
                id="confirm-password"
                name="confirm-password"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-4 py-3 bg-[var(--var(--background)] border border-[var(--border)] rounded-xl text-[var(--foreground)] placeholder-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500 transition-all"
                placeholder={t('passwordPlaceholder')}
              />
            </div>

            {/* Legal Agreement */}
            <div className="flex items-start gap-3 p-4 bg-[var(--surface)] rounded-lg border border-[var(--border)]">
              <input
                id="accept-legal"
                name="accept-legal"
                type="checkbox"
                checked={acceptedLegal}
                onChange={(e) => setAcceptedLegal(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[var(--border)] bg-[var(--background)] text-purple-600 focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
                required
              />
              <label htmlFor="accept-legal" className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {t('agreeTo')}{' '}
                <Link
                  href={`/${locale}/terms`}
                  className="text-purple-600 hover:text-purple-500 dark:text-purple-400 dark:hover:text-purple-300 underline underline-offset-2"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('legal.terms.title')}
                </Link>{' '}
                {t('and')}{' '}
                <Link
                  href={`/${locale}/privacy`}
                  className="text-purple-600 hover:text-purple-500 dark:text-purple-400 dark:hover:text-purple-300 underline underline-offset-2"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('legal.privacy.title')}
                </Link>
                .
              </label>
            </div>

            <button
              type="submit"
              disabled={loading || !acceptedLegal}
              className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
            >
              {loading ? (
                <>
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>{t('creatingAccount')}</span>
                </>
              ) : (
                <>
                  <span>{t('signUp')}</span>
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </>
              )}
            </button>
          </form>

          {/* Footer */}
          <p className="text-center text-sm text-[var(--text-secondary)]">
            {t('hasAccount')}{' '}
            <Link
              href={`/${locale}/login`}
              className="font-medium text-purple-600 hover:text-purple-500 dark:text-purple-400 dark:hover:text-purple-300"
            >
              {t('signInNow')}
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
