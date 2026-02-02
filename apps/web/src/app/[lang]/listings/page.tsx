'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useListingsStore } from '@/store/listingsStore';
import { useJobsStore } from '@/store/jobsStore';
import ListingCard from '@/components/listings/ListingCard';
import JobCreatorCard from '@/components/listings/JobCreatorCard';
import JobStatusCard from '@/components/listings/JobStatusCard';
import ListingsToolbar from '@/components/listings/ListingsToolbar';
import ListingPreviewModal from '@/components/listings/ListingPreviewModal';
import type { VideoJob } from '@/lib/types';
import { useTranslation } from '@/lib/i18n/client';
import { useAuth } from '@/contexts/AuthContext';

export default function ListingsPage() {
  const { t } = useTranslation('listings');
  const { t: tCommon } = useTranslation('common');
  const router = useRouter();
  const pathname = usePathname();
  const locale = pathname.split('/')[1] || 'en';
  const { user, loading: authLoading } = useAuth();
  const {
    listings,
    loading,
    error,
    query,
    setQuery,
    fetchListings,
  } = useListingsStore();
  const {
    job,
    loading: jobLoading,
    previewLoading,
    previewData,
    estimatedDuration,
    error: jobError,
    setError: setJobError,
    previewUrl,
    clearPreview,
    refreshJob,
  } = useJobsStore();
  const [jobUrl, setJobUrl] = useState('');

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/${locale}/login`);
      return;
    }
    if (user) {
      void fetchListings({ page: 1, limit: 20 });
    }
  }, [fetchListings, authLoading, user, router, locale]);

  // Poll for job status updates
  useEffect(() => {
    if (!job || !job.id) return;
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') return;

    const interval = setInterval(async () => {
      await refreshJob(job.id);
    }, 3000);

    return () => clearInterval(interval);
  }, [job, refreshJob]);

  const progress = useMemo(() => {
    if (!job) return 0;
    const map: Record<VideoJob['status'], number> = {
      pending: 5,
      scraping: 10,
      awaiting_approval: 15,
      generating_story: 25,
      generating_voice: 45,
      generating_subtitles: 60,
      rendering: 80,
      uploading: 95,
      completed: 100,
      failed: 0,
      cancelled: 0,
    };
    return map[job.status] ?? 0;
  }, [job]);

  const handlePreview = async () => {
    setJobError('');

    if (!jobUrl.trim()) {
      setJobError('URL is required');
      return;
    }

    await previewUrl(jobUrl.trim());
  };

  const handleClosePreview = () => {
    clearPreview();
    setJobUrl('');
  };

  const handleSearch = () => {
    void fetchListings({
      page: 1,
      limit: 20,
      q: query.trim() ? query.trim() : undefined,
    });
  };

  const handleReset = () => {
    setQuery('');
    void fetchListings({ page: 1, limit: 20 });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-3">
          <svg className="animate-spin w-6 h-6 text-purple-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
          <span className="text-[var(--text-secondary)]">{tCommon('loading')}</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-red-500 text-xl mb-2">⚠️</div>
          <p className="text-red-500">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-4xl font-bold text-[var(--foreground)] mb-4">{t('title')}</h1>
        <p className="text-[var(--text-secondary)] mb-6">{t('subtitle')}</p>

        {/* Job Creator Card */}
        <JobCreatorCard
          jobUrl={jobUrl}
          loading={jobLoading}
          previewLoading={previewLoading}
          error={jobError}
          onUrlChange={setJobUrl}
          onPreview={handlePreview}
        />

        {/* Active Job Status */}
        {job && !previewData && (
          <JobStatusCard job={job} progress={progress} />
        )}

        {/* Preview Modal */}
        {previewData && (
          <ListingPreviewModal
            listing={previewData}
            estimatedDuration={estimatedDuration}
            onClose={handleClosePreview}
          />
        )}

        {/* Search Toolbar */}
        <ListingsToolbar
          query={query}
          onQueryChange={setQuery}
          onSearch={handleSearch}
          onReset={handleReset}
        />

        {/* Listings Grid */}
        {listings.length === 0 ? (
          <div className="text-center py-12">
            <div className="text-6xl mb-4">🏠</div>
            <p className="text-[var(--text-secondary)] text-lg">{t('noListings')}</p>
            <p className="text-[var(--text-secondary)] text-sm mt-2">
              {t('noListingsHint')}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
