import { redirect } from 'next/navigation';
import { getTranslations } from '@/lib/i18n';

interface CheckoutSuccessPageProps {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ session_id?: string }>;
}

export default async function CheckoutSuccessPage({
  params,
  searchParams,
}: CheckoutSuccessPageProps) {
  const { lang } = await params;
  const { session_id } = await searchParams;
  const { t } = await getTranslations(lang as 'en' | 'nl' | 'fr');

  // Validate session_id exists
  if (!session_id) {
    redirect(`/${lang}`);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100 dark:from-gray-900 dark:to-gray-800 px-4">
      <div className="max-w-md w-full">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 text-center">
          {/* Success Icon */}
          <div className="mb-6 flex justify-center">
            <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center">
              <svg
                className="w-12 h-12 text-green-600 dark:text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
          </div>

          {/* Success Message */}
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
            {t('checkout.success_title') || 'Payment Successful!'}
          </h1>

          <p className="text-gray-600 dark:text-gray-300 mb-6">
            {t('checkout.success_message') ||
              'Thank you for your purchase. Your video is being prepared.'}
          </p>

          {/* Next Steps */}
          <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 mb-6 text-left">
            <h2 className="font-semibold text-blue-900 dark:text-blue-300 mb-2">
              {t('checkout.next_steps') || 'What happens next:'}
            </h2>
            <ol className="text-sm text-blue-800 dark:text-blue-200 space-y-1 list-decimal list-inside">
              <li>{t('checkout.step1') || 'We\'ll process your video'}</li>
              <li>{t('checkout.step2') || 'You\'ll receive an email with download link'}</li>
              <li>
                {t('checkout.step3') || 'Download your high-quality video'}
              </li>
            </ol>
          </div>

          {/* Session ID (for debugging) */}
          {process.env.NODE_ENV === 'development' && (
            <div className="text-xs text-gray-400 mb-4 break-all">
              Session: {session_id}
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3">
            <a
              href={`/${lang}/jobs`}
              className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
            >
              {t('checkout.view_jobs') || 'View My Videos'}
            </a>
            <a
              href={`/${lang}`}
              className="block w-full bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 font-semibold py-3 px-6 rounded-lg transition-colors"
            >
              {t('checkout.back_home') || 'Back to Home'}
            </a>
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
