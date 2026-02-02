'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useParams } from 'next/navigation';
import { useTranslation } from '@/lib/i18n/client';
import { aiApi, jobsApi, brandApi } from '@/lib/api';
import type { PreviewListing } from '@/lib/types';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { AdvancedVideoSettings, defaultAdvancedSettings } from '@/components/video-settings';
import type { AdvancedSettings } from '@/components/video-settings';

type PreviewResult = {
  jobId: string;
  listing: PreviewListing;
  estimatedDuration: number;
};

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return 'Unknown error';
}

export default function JobsPage() {
  const { t, locale } = useTranslation('videoJobs');
  const { t: tPropertyType } = useTranslation('propertyType');
  const router = useRouter();
  const params = useParams<{ lang?: string }>();
  const routeLocale = (typeof params?.lang === 'string' && params.lang) || locale;
  const { user, loading: authLoading } = useAuth();
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [error, setError] = useState('');
  const [voiceId, setVoiceId] = useState('');
  const [voices, setVoices] = useState<Array<{ voiceId: string; name: string; language?: string }>>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);
  const [voicesError, setVoicesError] = useState('');
  const [voiceQuery, setVoiceQuery] = useState('');
  const [musicId, setMusicId] = useState('');
  const [musicVolume, setMusicVolume] = useState(0.2);
  const [musicTracks, setMusicTracks] = useState<Array<{ id: string; title: string; artist: string }>>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [brandAssets, setBrandAssets] = useState<Array<{ id: string; name: string; type: string; url: string }>>([]);
  const [advancedSettings, setAdvancedSettings] = useState<AdvancedSettings>(defaultAdvancedSettings);

  const formatPrice = (value?: number | string | null) => {
    if (value === null || value === undefined) return null;
    const localeCode = routeLocale === 'nl' ? 'nl-BE' : routeLocale === 'fr' ? 'fr-BE' : 'en-US';
    const parsePriceString = (input: string) => {
      const trimmed = input.trim();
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

    const numericValue =
      typeof value === 'number' ? value : typeof value === 'string' ? parsePriceString(value) : null;
    if (numericValue === null) return value;

    const isWhole = Number.isInteger(numericValue);
    return new Intl.NumberFormat(localeCode, {
      style: 'currency',
      currency: 'EUR',
      currencyDisplay: 'symbol',
      maximumFractionDigits: isWhole ? 0 : 2,
      minimumFractionDigits: isWhole ? 0 : 2,
    }).format(numericValue);
  };

  // Track if initial data has been loaded to prevent duplicate calls
  const dataLoadedRef = useRef(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/${routeLocale}/login`);
    }
  }, [authLoading, user, router, routeLocale]);

  // Consolidated data loading - voices, music, and brand assets loaded together once
  useEffect(() => {
    if (!user || dataLoadedRef.current) return;
    let cancelled = false;

    const loadInitialData = async () => {
      dataLoadedRef.current = true;
      setVoicesLoading(true);
      setMusicLoading(true);
      setVoicesError('');
      setMusicError('');

      try {
        const [voicesResponse, musicResponse, brandResponse] = await Promise.all([
          aiApi.getVoices().catch((err) => {
            if (!cancelled) setVoicesError(err instanceof Error ? err.message : 'Voices could not be loaded');
            return { data: [] };
          }),
          aiApi.getMusic().catch((err) => {
            if (!cancelled) setMusicError(err instanceof Error ? err.message : 'Music could not be loaded');
            return { data: [] };
          }),
          brandApi.getAssets().catch(() => ({ assets: [] })),
        ]);

        if (!cancelled) {
          setVoices(voicesResponse.data || []);
          setMusicTracks(musicResponse.data || []);
          setBrandAssets(
            (brandResponse.assets || []).map((asset) => ({
              id: asset.id,
              name: asset.name,
              type: asset.type,
              url: asset.filePath,
            }))
          );
        }
      } finally {
        if (!cancelled) {
          setVoicesLoading(false);
          setMusicLoading(false);
        }
      }
    };

    loadInitialData();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await jobsApi.preview(url);
      setPreview(result);
      toast.success(t('previewCreated') || 'Preview created successfully');
    } catch (err: unknown) {
      const raw = getErrorMessage(err);
      const message = raw.includes('Unsupported listing source')
        ? 'Desteklenmeyen ilan kaynağı. Desteklenenler: immoweb.be, zimmo.be, immoscoop.be'
        : raw || t('failed');
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async () => {
    if (!preview) return;
    setLoading(true);

    try {
      const trimmedVoiceId = voiceId.trim();
      const selectedMusicId = musicId || undefined;
      const avatarConfig = advancedSettings.avatarConfig.enabled ? {
        enabled: true,
        provider: advancedSettings.avatarConfig.provider,
        avatarId: advancedSettings.avatarConfig.avatarId || undefined,
        customAvatarImage: advancedSettings.avatarConfig.customAvatarImage?.trim() || undefined,
        voiceId: advancedSettings.avatarConfig.voiceId?.trim() || undefined,
        position: advancedSettings.avatarConfig.position,
        scale: advancedSettings.avatarConfig.scale,
        backgroundType: advancedSettings.avatarConfig.backgroundType,
      } : undefined;

      const job = await jobsApi.approve(preview.jobId, {
        language: 'nl',
        style: 'modern',
        voiceId: trimmedVoiceId || undefined,
        musicId: selectedMusicId,
        musicVolume: selectedMusicId ? musicVolume : undefined,
        videoSettings: advancedSettings.videoSettings,
        audioSettings: {
          ...advancedSettings.audioSettings,
          musicId: selectedMusicId,
          musicVolume: selectedMusicId ? advancedSettings.audioSettings.musicVolume : undefined,
        },
        effectsSettings: advancedSettings.effectsSettings,
        introSettings: advancedSettings.introSettings,
        outroSettings: advancedSettings.outroSettings,
        brandSettings: advancedSettings.brandSettings,
        avatarConfig,
        avatar: avatarConfig ? {
          enabled: true,
          avatarId: avatarConfig.avatarId,
          customAvatarImage: avatarConfig.customAvatarImage,
          position: avatarConfig.position === 'left' || avatarConfig.position === 'right'
            ? avatarConfig.position
            : 'right',
          scale: avatarConfig.scale,
        } : undefined,
      });
      toast.success(t('jobApproved') || 'Video generation started');
      router.push(`/${routeLocale}/jobs/${job.id}`);
    } catch (err: unknown) {
      const errorMsg = getErrorMessage(err) || t('failed');
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen px-4 py-8">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-[var(--foreground)]">{t('title')}</h1>
          <p className="text-[var(--text-secondary)] mt-2">
            {t('pasteUrl')} — video oluşturma akışı bu sayfadan başlar.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <span className="text-sm text-[var(--text-muted)] bg-[var(--surface)] border border-[var(--border)] rounded-full px-3 py-1">
              Jobs = URL → Video üretimi
            </span>
            <Link
              href={`/${routeLocale}/listings`}
              className="text-sm text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300"
            >
              Listings sayfasına git →
            </Link>
          </div>
        </div>

      {/* URL Input Form */}
      <form onSubmit={handleSubmit} className="card p-6 mb-8">
        <div className="mb-4">
          <label htmlFor="url" className="block text-sm font-medium text-[var(--foreground)] mb-2">
            {t('pasteUrl')}
          </label>
          <input
            id="url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={t('urlPlaceholder')}
            className="w-full px-4 py-3 rounded-lg border border-[var(--border)] bg-[var(--background)] focus:outline-none focus:ring-2 focus:ring-purple-500"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading || !url}
          className="btn-primary w-full"
        >
          {loading ? t('creating') : t('preview')}
        </button>

        {error && (
          <div className="mt-4 p-4 rounded-lg bg-red-100 dark:bg-red-900/20 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800">
            {error}
          </div>
        )}
      </form>

      {/* Preview Section */}
      {preview && (
        <div className="card p-6">
          <h2 className="text-2xl font-bold text-[var(--foreground)] mb-4">{t('previewTitle')}</h2>

          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-lg text-[var(--foreground)]">{preview.listing.title}</h3>
              {formatPrice(preview.listing.price) && (
                <p className="text-[var(--text-secondary)]">{formatPrice(preview.listing.price)}</p>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {preview.listing.bedrooms && (
                <div>
                  <span className="text-sm text-[var(--text-secondary)]">{t('bedrooms')}</span>
                  <p className="font-semibold text-[var(--foreground)]">{preview.listing.bedrooms}</p>
                </div>
              )}
              {preview.listing.bathrooms && (
                <div>
                  <span className="text-sm text-[var(--text-secondary)]">{t('bathrooms')}</span>
                  <p className="font-semibold text-[var(--foreground)]">{preview.listing.bathrooms}</p>
                </div>
              )}
              {preview.listing.area && (
                <div>
                  <span className="text-sm text-[var(--text-secondary)]">{t('area')}</span>
                  <p className="font-semibold text-[var(--foreground)]">{preview.listing.area} m²</p>
                </div>
              )}
              {preview.listing.propertyType && (
                <div>
                  <span className="text-sm text-[var(--text-secondary)]">{t('propertyType')}</span>
                  <p className="font-semibold text-[var(--foreground)]">{tPropertyType(preview.listing.propertyType)}</p>
                </div>
              )}
            </div>

            {preview.listing.images && preview.listing.images.length > 0 ? (
              <div>
                <h4 className="font-semibold text-[var(--foreground)] mb-2">Images</h4>
                <div className="grid grid-cols-4 gap-2">
                  {preview.listing.images.slice(0, 8).map((img, idx) => (
                    <img
                      key={idx}
                      src={img.url}
                      alt={img.alt || `Image ${idx + 1}`}
                      className="w-full h-24 object-cover rounded-lg"
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-900/20 text-sm text-red-600 dark:text-red-300">
                {t('noImages')}
              </div>
            )}

            <div className="pt-4 border-t border-[var(--border)]">
              <div className="mb-4">
                <h4 className="font-semibold text-[var(--foreground)] mb-2">{t('videoOptions')}</h4>
                <div className="text-sm text-[var(--text-secondary)]">
                  <p>{t('language')}: Dutch (NL)</p>
                  <p>{t('duration')}: ~45 {t('minutes')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-sm text-[var(--text-muted)] mb-1">{t('voiceId')}</label>
                  <input
                    value={voiceQuery}
                    onChange={(e) => setVoiceQuery(e.target.value)}
                    placeholder={t('voiceSearchPlaceholder')}
                    className="mb-2 w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                  />
                  <select
                    value={voiceId}
                    onChange={(e) => setVoiceId(e.target.value)}
                    className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="">{t('voicePlaceholder')}</option>
                    {voices
                      .filter((voice) => {
                        if (!voiceQuery.trim()) return true;
                        const q = voiceQuery.trim().toLowerCase();
                        return voice.name.toLowerCase().includes(q) || voice.voiceId.toLowerCase().includes(q);
                      })
                      .map((voice) => (
                        <option key={voice.voiceId} value={voice.voiceId}>
                          {voice.name}
                        </option>
                      ))}
                  </select>
                  {voicesLoading ? (
                    <p className="text-xs text-[var(--text-muted)] mt-1">{t('voicesLoading')}</p>
                  ) : voicesError ? (
                    <p className="text-xs text-red-500 mt-1">{voicesError}</p>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)] mt-1">{t('voiceHelp')}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm text-[var(--text-muted)] mb-1">{t('music')}</label>
                  <select
                    value={musicId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setMusicId(nextId);
                      setAdvancedSettings((prev) => ({
                        ...prev,
                        audioSettings: {
                          ...prev.audioSettings,
                          musicId: nextId || undefined,
                        },
                      }));
                    }}
                    className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="">{t('musicNone')}</option>
                    {musicTracks.map((track) => (
                      <option key={track.id} value={track.id}>
                        {track.title} · {track.artist}
                      </option>
                    ))}
                  </select>
                  {musicLoading ? (
                    <p className="text-xs text-[var(--text-muted)] mt-1">{t('musicLoading')}</p>
                  ) : musicError ? (
                    <p className="text-xs text-red-500 mt-1">{musicError}</p>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)] mt-1">{t('musicHelp')}</p>
                  )}
                  <label className="block text-sm text-[var(--text-muted)] mt-3 mb-1">
                    {t('musicVolume')} ({musicVolume.toFixed(2)})
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={musicVolume}
                    onChange={(e) => {
                      const nextVolume = parseFloat(e.target.value);
                      setMusicVolume(nextVolume);
                      setAdvancedSettings((prev) => ({
                        ...prev,
                        audioSettings: {
                          ...prev.audioSettings,
                          musicVolume: nextVolume,
                        },
                      }));
                    }}
                    className="w-full"
                    disabled={!musicId}
                  />
                </div>
              </div>

              <div className="mt-2 p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                <AdvancedVideoSettings
                  settings={advancedSettings}
                  onChange={(newSettings) => {
                    setAdvancedSettings(newSettings);
                    if (newSettings.audioSettings.musicVolume !== undefined) {
                      setMusicVolume(newSettings.audioSettings.musicVolume);
                    }
                  }}
                  brandAssets={brandAssets}
                  onBrandAssetsChange={setBrandAssets}
                  disabled={loading || !preview.listing.images?.length}
                />
              </div>

              <button
                onClick={handleApprove}
                disabled={loading || !preview.listing.images?.length}
                className="btn-primary w-full"
              >
                {loading ? t('generating') : t('generateVideo')}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </main>
  );
}
