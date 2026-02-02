'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useJobsStore } from '@/store/jobsStore';
import { useTranslation } from '@/lib/i18n/client';
import { aiApi, brandApi } from '@/lib/api';
import type { PreviewListing } from '@/lib/types';
import { AdvancedVideoSettings, defaultAdvancedSettings } from '@/components/video-settings';
import type { AdvancedSettings } from '@/components/video-settings';

interface ListingPreviewModalProps {
  listing: PreviewListing;
  estimatedDuration: number;
  onClose: () => void;
}

export default function ListingPreviewModal({
  listing,
  estimatedDuration,
  onClose,
}: ListingPreviewModalProps) {
  const { t } = useTranslation('videoJobs');
  const { t: tCommon } = useTranslation('common');
  const { t: tVideo } = useTranslation('video');
  const { t: tListing } = useTranslation('listingDetail');
  const { approveJob, cancelJob, loading, error } = useJobsStore();

  const [language, setLanguage] = useState<'nl' | 'fr' | 'en'>('nl');
  const [style, setStyle] = useState<'modern' | 'classic' | 'luxury' | 'minimalist' | 'dynamic'>('modern');
  const [renderEngine, setRenderEngine] = useState<'ffmpeg' | 'remotion'>('remotion');
  const [duration, setDuration] = useState(45);
  const [voiceId, setVoiceId] = useState('');
  const [voices, setVoices] = useState<Array<{ voiceId: string; name: string; language?: string }>>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);
  const [voicesError, setVoicesError] = useState('');
  const [voiceQuery, setVoiceQuery] = useState('');
  const [musicTracks, setMusicTracks] = useState<Array<{ id: string; title: string; artist: string }>>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [musicId, setMusicId] = useState('');
  const [musicVolume, setMusicVolume] = useState(0.2);
  const [brandAssets, setBrandAssets] = useState<Array<{ id: string; name: string; type: string; url: string }>>([]);
  const [advancedSettings, setAdvancedSettings] = useState<AdvancedSettings>(defaultAdvancedSettings);
  
  useEffect(() => {
    let active = true;
    const loadVoices = async () => {
      setVoicesLoading(true);
      setVoicesError('');
      try {
        const response = await aiApi.getVoices();
        if (!active) return;
        setVoices(response.data || []);
      } catch (err) {
        if (!active) return;
        setVoicesError(
          err instanceof Error ? err.message : 'Voices could not be loaded'
        );
      } finally {
        if (active) setVoicesLoading(false);
      }
    };

    loadVoices();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadMusic = async () => {
      setMusicLoading(true);
      setMusicError('');
      try {
        const response = await aiApi.getMusic();
        if (!active) return;
        setMusicTracks(response.data || []);
      } catch (err) {
        if (!active) return;
        setMusicError(
          err instanceof Error ? err.message : 'Music could not be loaded'
        );
      } finally {
        if (active) setMusicLoading(false);
      }
    };

    loadMusic();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadBrandAssets = async () => {
      try {
        const response = await brandApi.getAssets();
        if (!active) return;
        setBrandAssets(
          (response.assets || []).map((asset) => ({
            id: asset.id,
            name: asset.name,
            type: asset.type,
            url: asset.filePath,
          }))
        );
      } catch {
        if (active) setBrandAssets([]);
      }
    };
    loadBrandAssets();
    return () => {
      active = false;
    };
  }, []);

  const handleApprove = async () => {
    const selectedMusicId = musicId || undefined;
    const avatarConfig = advancedSettings.avatarConfig.enabled
      ? {
        enabled: true,
        provider: advancedSettings.avatarConfig.provider,
        avatarId: advancedSettings.avatarConfig.avatarId || undefined,
        customAvatarImage: advancedSettings.avatarConfig.customAvatarImage?.trim() || undefined,
        voiceId: advancedSettings.avatarConfig.voiceId?.trim() || undefined,
        position: advancedSettings.avatarConfig.position,
        scale: advancedSettings.avatarConfig.scale,
        backgroundType: advancedSettings.avatarConfig.backgroundType,
      }
      : undefined;

    await approveJob({
      language,
      style,
      duration,
      renderEngine,
      voiceId: voiceId.trim() || undefined,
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
  };

  const handleCancel = async () => {
    await cancelJob();
    onClose();
  };

  const filteredVoices = voices.filter((voice) => {
    if (!voiceQuery.trim()) return true;
    const q = voiceQuery.trim().toLowerCase();
    return voice.name.toLowerCase().includes(q) || voice.voiceId.toLowerCase().includes(q);
  });
  const recommendedVoices = filteredVoices.filter((voice) => voice.language === language);
  const otherVoices = filteredVoices.filter((voice) => voice.language !== language);

  const formatPrice = (price?: number, type?: string) => {
    if (!price) {
      // Price on request - language specific
      const locale = language === 'nl' ? 'nl-BE' : language === 'fr' ? 'fr-BE' : 'en-BE';
      const messages: Record<string, string> = {
        'nl-BE': 'Prijs op aanvraag',
        'fr-BE': 'Prix sur demande',
        'en-BE': 'Price on request',
      };
      return messages[locale] || messages['en-BE'];
    }
    
    const locale = language === 'nl' ? 'nl-BE' : language === 'fr' ? 'fr-BE' : 'en-BE';
    const formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    }).format(price);
    
    if (type === 'rent') {
      const rentSuffix: Record<string, string> = {
        'nl-BE': '/maand',
        'fr-BE': '/mois',
        'en-BE': '/month',
      };
      return `${formatted} ${rentSuffix[locale] || rentSuffix['en-BE']}`;
    }
    
    return formatted;
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] rounded-xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-[var(--border)] flex justify-between items-center">
          <h2 className="text-xl font-bold">{t('previewTitle')}</h2>
          <button
            onClick={onClose}
            className="text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-4 overflow-y-auto max-h-[calc(90vh-200px)]">
          {/* Images Grid */}
          {listing.images && listing.images.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mb-4">
              {listing.images.slice(0, 6).map((img, idx) => (
                <div key={idx} className="relative aspect-video rounded-lg overflow-hidden">
                  <Image
                    src={img.url}
                    alt={img.alt || `Image ${idx + 1}`}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ))}
            </div>
          )}

          {/* Listing Details */}
          <div className="space-y-4">
            <h3 className="text-2xl font-bold">{listing.title}</h3>

            <div className="flex flex-wrap gap-4 text-[var(--text-secondary)]">
              <span className="text-green-600 dark:text-green-400 font-bold text-xl">
                {formatPrice(listing.price, listing.priceType)}
              </span>
              {listing.city && (
                <span className="flex items-center gap-1">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  </svg>
                  {listing.city}{listing.postalCode ? `, ${listing.postalCode}` : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-4 border-y border-[var(--border)]">
              {listing.propertyType && (
                <div className="text-center">
                  <div className="text-[var(--text-muted)] text-sm">{t('propertyType')}</div>
                  <div className="font-medium capitalize">{listing.propertyType}</div>
                </div>
              )}
              {listing.bedrooms && (
                <div className="text-center">
                  <div className="text-[var(--text-muted)] text-sm">{t('bedrooms')}</div>
                  <div className="font-medium">{listing.bedrooms}</div>
                </div>
              )}
              {listing.bathrooms && (
                <div className="text-center">
                  <div className="text-[var(--text-muted)] text-sm">{t('bathrooms')}</div>
                  <div className="font-medium">{listing.bathrooms}</div>
                </div>
              )}
              {listing.area && (
                <div className="text-center">
                  <div className="text-[var(--text-muted)] text-sm">{t('area')}</div>
                  <div className="font-medium">{listing.area} m²</div>
                </div>
              )}
            </div>

            {listing.description && (
              <p className="text-[var(--text-secondary)] text-sm line-clamp-4">{listing.description}</p>
            )}

            {listing.features && listing.features.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {listing.features.slice(0, 8).map((feature, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 bg-[var(--surface)] text-[var(--text-secondary)] text-sm rounded border border-[var(--border)]"
                  >
                    {feature}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Video Options */}
          <div className="mt-6 p-4 bg-[var(--surface)] rounded-lg border border-[var(--border)]">
            <h4 className="font-medium mb-4">{t('videoOptions')}</h4>

            {/* Language & Duration */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div>
                <label htmlFor="language" className="block text-[var(--text-muted)] text-sm mb-1">
                  {t('language')}
                </label>
                <select
                  id="language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'nl' | 'fr' | 'en')}
                  className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                  aria-label={t('language')}
                >
                  <option value="nl">{tVideo('language.nl')}</option>
                  <option value="fr">{tVideo('language.fr')}</option>
                  <option value="en">{tVideo('language.en')}</option>
                </select>
              </div>

              <div>
                <label htmlFor="duration" className="block text-[var(--text-muted)] text-sm mb-1">
                  {t('duration')}: <span className="font-medium text-[var(--foreground)]">{duration}s</span>
                </label>
                <input
                  id="duration"
                  type="range"
                  min="30"
                  max="90"
                  step="15"
                  value={duration}
                  onChange={(e) => setDuration(parseInt(e.target.value))}
                  className="w-full accent-purple-500"
                  aria-label={t('duration')}
                  aria-valuemin={30}
                  aria-valuemax={90}
                  aria-valuenow={duration}
                />
                <div className="flex justify-between mt-1 text-xs text-[var(--text-muted)]">
                  <span>30s</span>
                  <span>60s</span>
                  <span>90s</span>
                </div>
              </div>
            </div>

            {/* Voice Settings */}
            <div className="mb-6">
              <label htmlFor="voiceId" className="block text-[var(--text-muted)] text-sm mb-1">
                {t('voiceId')}
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="search"
                  value={voiceQuery}
                  onChange={(e) => setVoiceQuery(e.target.value)}
                  placeholder={t('voiceSearchPlaceholder')}
                  className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                  aria-label={t('voiceSearchPlaceholder')}
                />
                <select
                  id="voiceId"
                  value={voiceId}
                  onChange={(e) => setVoiceId(e.target.value)}
                  className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                  aria-label={t('voiceId')}
                >
                  <option value="">{t('voicePlaceholder')}</option>
                  {recommendedVoices.length > 0 && (
                    <optgroup label={t('voiceRecommended')}>
                      {recommendedVoices.map((voice) => (
                        <option key={voice.voiceId} value={voice.voiceId}>
                          {voice.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherVoices.length > 0 && (
                    <optgroup label={t('voiceAll')}>
                      {otherVoices.map((voice) => (
                        <option key={voice.voiceId} value={voice.voiceId}>
                          {voice.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
              {!voicesLoading && !voicesError && filteredVoices.length === 0 && voiceQuery && (
                <p className="text-[var(--text-muted)] text-xs mt-1">{t('voicesEmpty')}</p>
              )}
              {voicesLoading ? (
                <p className="text-[var(--text-muted)] text-xs mt-1 flex items-center gap-1">
                  <svg className="animate-spin w-3 h-3" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  {t('voicesLoading')}
                </p>
              ) : voicesError ? (
                <p className="text-red-500 text-xs mt-1">{voicesError}</p>
              ) : (
                <p className="text-[var(--text-muted)] text-xs mt-1">{t('voiceHelp')}</p>
              )}
            </div>

            {/* Style & Renderer */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div>
                <label className="block text-[var(--text-muted)] text-sm mb-1">{tListing('style')}</label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value as typeof style)}
                  className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                >
                  <option value="modern">{tVideo('style.modern')}</option>
                  <option value="classic">{tVideo('style.classic')}</option>
                  <option value="luxury">{tVideo('style.luxury')}</option>
                  <option value="minimalist">{tVideo('style.minimalist')}</option>
                  <option value="dynamic">{tVideo('style.dynamic')}</option>
                </select>
              </div>

              <div>
                <label className="block text-[var(--text-muted)] text-sm mb-1">{t('renderEngine')}</label>
                <select
                  value={renderEngine}
                  onChange={(e) => setRenderEngine(e.target.value as 'ffmpeg' | 'remotion')}
                  className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                >
                  <option value="ffmpeg">{t('rendererFFmpeg')}</option>
                  <option value="remotion">{t('rendererRemotion')}</option>
                </select>
                <p className="text-[var(--text-muted)] text-xs mt-1">
                  {t('rendererRemotionNote')}
                </p>
              </div>
            </div>

            {/* Music Settings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div>
                <label htmlFor="music-track" className="block text-[var(--text-muted)] text-sm mb-1">
                  {t('music')}
                </label>
                <select
                  id="music-track"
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
                  <p className="text-[var(--text-muted)] text-xs mt-1">{t('musicLoading')}</p>
                ) : musicError ? (
                  <p className="text-red-500 text-xs mt-1">{musicError}</p>
                ) : (
                  <p className="text-[var(--text-muted)] text-xs mt-1">{t('musicHelp')}</p>
                )}
              </div>

              <div>
                <label htmlFor="music-volume" className="block text-[var(--text-muted)] text-sm mb-1">
                  {t('musicVolume')}: <span className="font-medium text-[var(--foreground)]">{musicVolume.toFixed(2)}</span>
                </label>
                <input
                  id="music-volume"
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
                  className="w-full accent-purple-500"
                  disabled={!musicId}
                />
              </div>
            </div>

            {/* Advanced Video Settings */}
            <div className="mt-4">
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
                disabled={loading}
              />
            </div>

            {/* Estimated Time */}
            <div className="flex items-center gap-2 text-[var(--text-secondary)] text-sm mt-4 pt-4 border-t border-[var(--border)]">
              <svg className="w-4 h-4 text-[var(--primary)] flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>
                {t('estimatedTime')}: <strong className="text-[var(--foreground)]">~{Math.ceil(estimatedDuration / 60)} {t('minutes')}</strong>
              </span>
            </div>
            <p className="text-[var(--text-muted)] text-xs mt-2">{t('pipelineNote')}</p>
          </div>

          {/* Error Display */}
          {error && (
            <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg border border-red-200 dark:border-red-800">
              <div className="flex items-start gap-2">
                <svg className="w-5 h-5 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span className="flex-1">{error}</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--border)] flex justify-end gap-3 bg-[var(--card)]">
          <button
            type="button"
            onClick={handleCancel}
            disabled={loading}
            className="px-4 py-2 bg-[var(--surface)] text-[var(--foreground)] rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label={tCommon('cancel')}
          >
            {tCommon('cancel')}
          </button>
          <button
            type="button"
            onClick={handleApprove}
            disabled={loading || !language || !style}
            className="px-6 py-2 bg-[var(--primary)] text-white rounded-lg hover:bg-[var(--primary-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2"
            aria-label={t('generateVideo')}
          >
            {loading ? (
              <>
                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                {t('generating')}
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 1118 0z" />
                </svg>
                {t('generateVideo')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
