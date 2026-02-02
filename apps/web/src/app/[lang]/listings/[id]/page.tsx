'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter, usePathname } from 'next/navigation';
import { listingsApi, videosApi, jobsApi } from '@/lib/api';
import type { Listing, Video } from '@/lib/types';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n/client';
import { useJobsStore } from '@/store/jobsStore';
import ListingPreviewModal from '@/components/listings/ListingPreviewModal';
import { useAuth } from '@/contexts/AuthContext';

export default function ListingDetailPage() {
  const { t } = useTranslation('listingDetail');
  const commonTranslations = useTranslation('common');
  const videoTranslations = useTranslation('video');
  const videoJobsTranslations = useTranslation('videoJobs');
  const propertyTypeTranslations = useTranslation('propertyType');
  const sourceTranslations = useTranslation('source');

  const tCommon = commonTranslations.t;
  const tVideo = videoTranslations.t;
  const tVideoJobs = videoJobsTranslations.t;
  const tPropertyType = propertyTypeTranslations.t;
  const tSource = sourceTranslations.t;

  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const locale = pathname.split('/')[1] || 'en';
  const id = params.id as string;
  const { user, loading: authLoading } = useAuth();

  const [listing, setListing] = useState<Listing | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [videoCreating, setVideoCreating] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const {
    previewUrl,
    previewLoading,
    previewData,
    estimatedDuration,
    clearPreview,
    lastJobId,
  } = useJobsStore();

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/${locale}/login`);
      return;
    }

    const fetchListing = async () => {
      try {
        const listingResponse = await listingsApi.getById(id);
        setListing(listingResponse);
        setLoading(false);
      } catch (err) {
        setError(t('propertyNotFound'));
        setLoading(false);
      }
    };

    const fetchVideos = async () => {
      try {
        const videosResponse = await videosApi.getAll({ limit: 20 });
        // Filter videos for this listing
        const listingVideos = (videosResponse.data || []).filter(
          (v: Video) => v.listingId === id
        );
        setVideos(listingVideos);
      } catch (err) {
        console.error('Failed to load videos:', err);
      }
    };

    if (id && user) {
      fetchListing();
      fetchVideos();
    }
  }, [id, t, user, authLoading, router, locale]);

  const createVideo = async () => {
    if (!listing?.id) {
      setError(t('videoCreateFailed'));
      return;
    }

    setVideoCreating(true);
    try {
      // Create job directly from listing (no re-scraping)
      const job = await jobsApi.createFromListing({
        listingId: listing.id,
        attested: true,
      });

      // Navigate to the job page for approval/configuration
      router.push(`/${locale}/jobs/${job.id}`);
    } catch (err) {
      console.error('Video creation failed:', err);
      setError(t('videoCreateFailed'));
    } finally {
      setVideoCreating(false);
    }
  };

  // Keep the existing useEffect for compatibility, though it won't be triggered anymore
  useEffect(() => {
    if (lastJobId) {
      setShowPreview(false);
      clearPreview();
      router.push(`/${locale}/jobs/${lastJobId}`);
    }
  }, [lastJobId, locale, router, clearPreview]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-[var(--foreground)]">{tCommon('loading')}</div>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-red-500">{error || t('propertyNotFound')}</div>
      </div>
    );
  }

  const mainImage = listing.images?.find(img => img.isMain) || listing.images?.[0];

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="max-w-6xl mx-auto">
        {/* Back button */}
        <Link
          href={`/${locale}/listings`}
          className="inline-flex items-center text-[var(--text-secondary)] hover:text-[var(--foreground)] mb-6 transition-colors"
        >
          <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {t('backToListings')}
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left column - Images and details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Main image */}
            <div className="glass-card overflow-hidden">
              {mainImage ? (
                <img
                  src={mainImage.url}
                  alt={mainImage.alt || listing.title}
                  className="w-full h-96 object-cover cursor-pointer hover:opacity-95 transition-opacity"
                  onClick={() => setLightboxIndex(listing.images?.findIndex(img => img.url === mainImage.url) ?? 0)}
                />
              ) : (
                <div className="w-full h-96 bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)]">
                  {t('noImage')}
                </div>
              )}
            </div>

            {/* Image gallery */}
            {listing.images && listing.images.length > 1 && (
              <div className="grid grid-cols-4 gap-4">
                {listing.images.map((image, idx) => (
                  <div
                    key={idx}
                    className={`glass-card overflow-hidden cursor-pointer ${image.url === mainImage?.url ? 'ring-2 ring-purple-500' : ''
                      }`}
                  >
                    <img
                      src={image.url}
                      alt={image.alt || `Image ${idx + 1}`}
                      className="w-full h-24 object-cover hover:scale-105 transition-transform"
                      onClick={() => setLightboxIndex(idx)}
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Listing details */}
            <div className="glass-card p-6">
              <h1 className="text-3xl font-bold text-[var(--foreground)] mb-2">{listing.title}</h1>

              {listing.price && (
                <p className="text-3xl font-bold text-blue-500 dark:text-blue-400 mb-4">
                  {(() => {
                    const raw = listing.price;
                    const localeCode = locale === 'nl' ? 'nl-BE' : locale === 'fr' ? 'fr-BE' : 'en-US';
                    const parsePriceString = (value: string) => {
                      const trimmed = value.trim();
                      const hasComma = trimmed.includes(',');
                      const hasDot = trimmed.includes('.');
                      let normalized = trimmed.replace(/[^\d,.-]/g, '');
                      if (hasComma && hasDot) {
                        if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
                          normalized = normalized.replace(/\./g, '').replace(',', '.');
                        } else {
                          normalized = normalized.replace(/,/g, '');
                        }
                      } else if (hasComma && !hasDot) {
                        normalized = normalized.replace(',', '.');
                      } else {
                        normalized = normalized.replace(/,/g, '');
                      }
                      const num = Number(normalized);
                      return Number.isFinite(num) ? num : null;
                    };

                    const numericValue = typeof raw === 'number' ? raw : typeof raw === 'string' ? parsePriceString(raw) : null;
                    if (numericValue === null) return raw;

                    const isWhole = Number.isInteger(numericValue);
                    return new Intl.NumberFormat(localeCode, {
                      style: 'currency',
                      currency: 'EUR',
                      currencyDisplay: 'symbol',
                      maximumFractionDigits: isWhole ? 0 : 2,
                      minimumFractionDigits: isWhole ? 0 : 2,
                    }).format(numericValue);
                  })()}
                </p>
              )}

              {listing.description && (
                <p className="text-[var(--text-secondary)] mb-6">{listing.description}</p>
              )}

              {/* Property details */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                {listing.bedrooms !== undefined && listing.bedrooms > 0 && (
                  <div className="flex items-center text-[var(--text-secondary)]">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                    </svg>
                    {t(listing.bedrooms === 1 ? 'bedroom' : 'bedrooms', { count: listing.bedrooms })}
                  </div>
                )}

                {listing.bathrooms !== undefined && listing.bathrooms > 0 && (
                  <div className="flex items-center text-[var(--text-secondary)]">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" />
                    </svg>
                    {t(listing.bathrooms === 1 ? 'bathroom' : 'bathrooms', { count: listing.bathrooms })}
                  </div>
                )}

                {listing.livingArea && (
                  <div className="flex items-center text-[var(--text-secondary)]">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
                    </svg>
                    {listing.livingArea} m²
                  </div>
                )}

                {listing.propertyType && (
                  <div className="flex items-center text-[var(--text-secondary)]">
                    <svg className="w-5 h-5 mr-2 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    {tPropertyType(listing.propertyType)}
                  </div>
                )}
              </div>

              {/* Address */}
              {(listing.address || listing.city || listing.postalCode) && (
                <div className="border-t border-[var(--border)] pt-4 mb-4">
                  <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">{t('address')}</h3>
                  <p className="text-[var(--text-secondary)]">
                    {[listing.address, listing.postalCode, listing.city]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {listing.province && (
                    <p className="text-[var(--text-muted)] text-sm">{listing.province}, {listing.country || 'Belgium'}</p>
                  )}
                </div>
              )}

              {/* Features */}
              {listing.features && listing.features.length > 0 && (
                <div className="border-t border-[var(--border)] pt-4">
                  <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">{t('features')}</h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {listing.features.map((feature, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-[var(--text-secondary)] bg-[var(--surface)] border border-[var(--border)] rounded-md px-3 py-2 leading-snug break-words">
                        <svg className="w-4 h-4 mr-2 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Energy rating */}
              {listing.energyRating && (
                <div className="border-t border-[var(--border)] pt-4">
                  <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">{t('energyRating')}</h3>
                  <span className="inline-block px-3 py-1 bg-[var(--surface)] text-[var(--foreground)] rounded border border-[var(--border)]">
                    {listing.energyRating}
                  </span>
                </div>
              )}

              {/* Source */}
              <div className="border-t border-[var(--border)] pt-4 mt-4">
                <p className="text-sm text-[var(--text-muted)]">
                  {t('source')}: <span className="capitalize">{tSource(listing.source)}</span>
                  {listing.sourceUrl && (
                    <>
                      {' | '}
                      <a
                        href={listing.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-purple-500 hover:text-purple-600 transition-colors"
                      >
                        {t('originalListing')}
                      </a>
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Right column - Videos and actions */}
          <div className="space-y-6">
            {/* Create video button */}
            <div className="glass-card p-6">
              <h2 className="text-xl font-semibold text-[var(--foreground)] mb-4">{t('createVideoTitle')}</h2>
              <p className="text-[var(--text-secondary)] text-sm mb-4">
                {t('createVideoDesc')}
              </p>
              <button
                className="btn-primary w-full"
                onClick={createVideo}
                disabled={videoCreating}
              >
                {videoCreating ? t('creating') : t('createVideoTitle')}
              </button>
            </div>

            {/* Videos */}
            {videos.length > 0 && (
              <div className="glass-card p-6">
                <h2 className="text-xl font-semibold text-[var(--foreground)] mb-4">{t('videos')}</h2>
                <div className="space-y-4">
                  {videos.map((video) => (
                    <div key={video.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-[var(--text-secondary)]">
                          {tVideo(`language.${video.language}`)} / {tVideo(`style.${video.style}`)}
                        </span>
                        <span className={`text-xs px-2 py-1 rounded ${video.status === 'completed' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' :
                          video.status === 'failed' ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300' :
                            'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300'
                          }`}>
                          {tVideo(`status.${video.status}`)}
                        </span>
                      </div>

                      {video.thumbnailUrl && (
                        <img
                          src={video.thumbnailUrl}
                          alt="Video thumbnail"
                          className="w-full h-32 object-cover rounded mb-2"
                        />
                      )}

                      {video.videoUrl && (
                        <div className="mt-2 text-center">
                          <video
                            src={video.videoUrl}
                            controls
                            className="w-full rounded-lg shadow-sm border border-[var(--border)]"
                            preload="metadata"
                          />
                          <a
                            href={video.videoUrl}
                            download
                            className="text-xs text-purple-600 hover:text-purple-800 mt-2 inline-block"
                          >
                            {t('downloadVideo') || 'Download Video'}
                          </a>
                        </div>
                      )}

                      {video.errorMessage && (
                        <p className="text-sm text-red-500 mt-2">{video.errorMessage}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Property info */}
            {listing.yearBuilt && (
              <div className="glass-card p-6">
                <h3 className="text-lg font-semibold text-[var(--foreground)] mb-2">{t('details')}</h3>
                <div className="space-y-2 text-sm">
                  <p className="text-[var(--text-secondary)]">
                    <span className="text-[var(--text-muted)]">{t('yearBuilt')}:</span> {listing.yearBuilt}
                  </p>
                  {listing.landArea && (
                    <p className="text-[var(--text-secondary)]">
                      <span className="text-[var(--text-muted)]">{t('landArea')}:</span> {listing.landArea} m²
                    </p>
                  )}
                  <p className="text-[var(--text-secondary)]">
                    <span className="text-[var(--text-muted)]">{t('propertyStatus')}:</span>{' '}
                    <span className={`${listing.status === 'active' ? 'text-green-500' :
                      listing.status === 'sold' || listing.status === 'rented' ? 'text-red-500' :
                        'text-[var(--text-muted)]'
                      }`}>
                      {listing.status === 'active' ? t('active') :
                        listing.status === 'sold' ? t('sold') :
                          listing.status === 'rented' ? t('rented') :
                            listing.status}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightboxIndex !== null && listing?.images && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            className="absolute top-4 right-4 text-white hover:text-gray-300 z-50 p-2"
            onClick={() => setLightboxIndex(null)}
          >
            <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {/* Previous Button */}
          <button
            className="absolute left-4 top-1/2 -translate-y-1/2 text-white hover:text-gray-300 p-2 bg-black/50 rounded-full"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : listing.images!.length - 1));
            }}
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Image */}
          <div className="relative max-w-full max-h-full" onClick={(e) => e.stopPropagation()}>
            <img
              src={listing.images[lightboxIndex].url}
              alt={listing.images[lightboxIndex].alt || `Gallery image ${lightboxIndex + 1}`}
              className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
            />
            <div className="absolute bottom-4 left-0 right-0 text-center text-white bg-black/50 py-2 rounded-b-lg">
              {lightboxIndex + 1} / {listing.images.length}
            </div>
          </div>

          {/* Next Button */}
          <button
            className="absolute right-4 top-1/2 -translate-y-1/2 text-white hover:text-gray-300 p-2 bg-black/50 rounded-full"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxIndex((prev) => (prev !== null && prev < listing.images!.length - 1 ? prev + 1 : 0));
            }}
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}

      {/* Preview Modal */}
      {showPreview && previewData && (
        <ListingPreviewModal
          listing={previewData}
          estimatedDuration={estimatedDuration}
          onClose={() => {
            setShowPreview(false);
            clearPreview();
          }}
        />
      )}

      {showPreview && previewLoading && !previewData && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] rounded-xl px-6 py-5 shadow-2xl">
            <p className="text-sm text-[var(--text-secondary)]">{tVideoJobs('previewLoading')}</p>
          </div>
        </div>
      )}
    </main>
  );
}
