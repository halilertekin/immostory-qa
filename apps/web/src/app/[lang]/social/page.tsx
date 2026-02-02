'use client';

import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTranslation } from '@/lib/i18n/client';

export default function SocialPage() {
    const { t } = useTranslation();
    const { user, loading } = useAuth();
    const router = useRouter();
    const { locale } = useLanguage();

    // Redirect to login if not authenticated
    if (!loading && !user) {
        router.push(`/${locale}/login`);
        return null;
    }

    if (loading) {
        return (
            <div className="flex justify-center items-center min-h-[50vh]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 py-8 max-w-7xl">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-[var(--foreground)] mb-2">
                    {t('social.title')}
                </h1>
                <p className="text-[var(--text-secondary)]">
                    {t('social.subtitle')}
                </p>
            </div>

            <div className="card p-12 border border-[var(--border)] bg-[var(--card)] rounded-xl shadow-sm text-center">
                <div className="text-6xl mb-6">📱</div>
                <h2 className="text-2xl font-bold text-[var(--foreground)] mb-4">
                    {t('social.comingSoon')}
                </h2>
                <p className="text-[var(--text-secondary)] mb-8 max-w-md mx-auto">
                    {t('social.comingSoonDesc')}
                </p>
                <div className="flex justify-center gap-4">
                    <Link
                        href={`/${locale}/dashboard`}
                        className="btn-primary"
                    >
                        {t('social.backToDashboard')}
                    </Link>
                    <Link
                        href={`/${locale}/jobs`}
                        className="btn-ghost"
                    >
                        {t('social.createVideo')}
                    </Link>
                </div>
            </div>

            {/* Feature Preview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
                <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl">
                    <div className="text-3xl mb-4">📅</div>
                    <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">
                        {t('social.features.scheduling')}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                        {t('social.features.schedulingDesc')}
                    </p>
                </div>
                <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl">
                    <div className="text-3xl mb-4">📊</div>
                    <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">
                        {t('social.features.analytics')}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                        {t('social.features.analyticsDesc')}
                    </p>
                </div>
                <div className="card p-6 border border-[var(--border)] bg-[var(--card)] rounded-xl">
                    <div className="text-3xl mb-4">🔄</div>
                    <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">
                        {t('social.features.autoPublish')}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)]">
                        {t('social.features.autoPublishDesc')}
                    </p>
                </div>
            </div>
        </div>
    );
}
