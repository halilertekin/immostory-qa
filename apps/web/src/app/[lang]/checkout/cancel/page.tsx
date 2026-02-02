import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getTranslations } from '@/lib/i18n';

interface CheckoutCancelPageProps {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ session_id?: string }>;
}

export default async function CheckoutCancelPage({
  params,
  searchParams,
}: CheckoutCancelPageProps) {
  const { lang } = await params;
  const { session_id } = await searchParams;
  const { t } = await getTranslations(lang as 'en' | 'nl' | 'fr');

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 to-orange-100 dark:from-gray-900 dark:to-gray-800 px-4">
      <div className="max-w-md w-full">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 text-center">
          {/* Cancel Icon */}
          <div className="mb-6 flex justify-center">
            <div className="w-20 h-20 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center">
              <svg
                className="w-12 h-12 text-red-600 dark:text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
          </div>

          {/* Cancel Message */}
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            {t('checkout.cancel_title') || 'Payment Cancelled'}
          </h1>

          <p className="text-gray-600 dark:text-gray-300 mb-6">
            {t('checkout.cancel_message') ||
              'Your payment was cancelled. No charges were made.'}
          </p>

          {/* Session ID (for debugging) */}
          {process.env.NODE_ENV === 'development' && session_id && (
            <div className="text-xs text-gray-400 mb-4 break-all">
              Session: {session_id}
            </div>
          )}

          {/* Retry Options */}
          <div className="bg-yellow-50 dark:bg-yellow-900/20 rounded-lg p-4 mb-6 text-left">
            <h2 className="font-semibold text-yellow-900 dark:text-yellow-300 mb-2">
              {t('checkout.try_again') || 'Want to try again?'}
            </h2>
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              {t('checkout.retry_message') ||
                'You can retry your purchase anytime. Your video is still available.'}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3">
            <Link
              href={`/${lang}/jobs`}
              className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors text-center"
            >
              {t('checkout.return_to_jobs') || 'Return to My Videos'}
            </Link>
            <Link
              href={`/${lang}`}
              className="block w-full bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 font-semibold py-3 px-6 rounded-lg transition-colors text-center"
            >
              {t('checkout.back_home') || 'Back to Home'}
            </Link>
          </div>
        </div>

        {/* Support Info */}
        <p className="text-center text-sm text-gray-600 dark:text-gray-400 mt-6">
          {t('checkout.need_help') || 'Need help?'}{' '}
          <a
            href="mailto:support@immostory.eu"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            {t('checkout.contact_support') || 'Contact Support'}
          </a>
        </p>
      </div>
    </div>
  );
}
