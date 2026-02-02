'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { aiApi, jobsApi, storageApi, higgsfieldApi, brandApi } from '@/lib/api';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n/client';
import type { VideoJob } from '@/lib/types';
import { AdvancedVideoSettings, defaultAdvancedSettings } from '@/components/video-settings';
import type { AdvancedSettings } from '@/components/video-settings';

type JobDetail = VideoJob & {
    videoUrl?: string | null;
    metadata?: {
        progress?: number;
        message?: string;
    };
};
type MusicTrack = {
    id: string;
    title: string;
    artist: string;
    mood?: string;
};

// Status color mapping - works in both light and dark modes
const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
        completed: 'bg-green-200 dark:bg-green-500/20 text-green-900 dark:text-green-300 border-green-300 dark:border-green-500/30',
        failed: 'bg-red-200 dark:bg-red-500/20 text-red-900 dark:text-red-300 border-red-300 dark:border-red-500/30',
        pending: 'bg-gray-200 dark:bg-gray-500/20 text-gray-900 dark:text-gray-300 border-gray-300 dark:border-gray-500/30',
        scraping: 'bg-blue-200 dark:bg-blue-500/20 text-blue-900 dark:text-blue-300 border-blue-300 dark:border-blue-500/30',
        awaiting_approval: 'bg-yellow-200 dark:bg-yellow-500/20 text-yellow-900 dark:text-yellow-300 border-yellow-300 dark:border-yellow-500/30',
        generating_story: 'bg-purple-200 dark:bg-purple-500/20 text-purple-900 dark:text-purple-300 border-purple-300 dark:border-purple-500/30',
        generating_voice: 'bg-indigo-200 dark:bg-indigo-500/20 text-indigo-900 dark:text-indigo-300 border-indigo-300 dark:border-indigo-500/30',
        generating_subtitles: 'bg-pink-200 dark:bg-pink-500/20 text-pink-900 dark:text-pink-300 border-pink-300 dark:border-pink-500/30',
        rendering: 'bg-orange-200 dark:bg-orange-500/20 text-orange-900 dark:text-orange-300 border-orange-300 dark:border-orange-500/30',
        uploading: 'bg-cyan-200 dark:bg-cyan-500/20 text-cyan-900 dark:text-cyan-300 border-cyan-300 dark:border-cyan-500/30',
        cancelled: 'bg-gray-200 dark:bg-gray-500/20 text-gray-900 dark:text-gray-300 border-gray-300 dark:border-gray-500/30',
    };
    return colors[status] || 'bg-blue-200 dark:bg-blue-500/20 text-blue-900 dark:text-blue-300 border-blue-300 dark:border-blue-500/30';
};

// Format status label
const formatStatusLabel = (status: string) => {
    return status
        .split('_')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
};

export default function JobDetailPage() {
    const { t } = useTranslation();
    const { t: tJobs } = useTranslation('videoJobs');
    const { t: tVideo } = useTranslation('video');
    const { t: tListing } = useTranslation('listingDetail');
    const params = useParams();
    const id = params.id as string;
    const locale = params.lang as string || 'en';

    const [job, setJob] = useState<JobDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [copySuccess, setCopySuccess] = useState(false);
    const [showShareMenu, setShowShareMenu] = useState(false);
    const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
    const [downloadLoading, setDownloadLoading] = useState(false);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [videoError, setVideoError] = useState<string>('');
    const [approveLoading, setApproveLoading] = useState(false);
    const [approveError, setApproveError] = useState('');
    const [approveRenderEngine, setApproveRenderEngine] = useState<'ffmpeg' | 'remotion'>('remotion');
    const [approveLanguage, setApproveLanguage] = useState<'nl' | 'fr' | 'en'>('nl');
    const [approveStyle, setApproveStyle] = useState<'modern' | 'classic' | 'luxury' | 'minimalist' | 'dynamic'>('modern');
    const [approveDuration, setApproveDuration] = useState(45);
    const [approveVoiceId, setApproveVoiceId] = useState('');
    const [approveMusicId, setApproveMusicId] = useState('');
    const [approveMusicVolume, setApproveMusicVolume] = useState(0.2);
    const [voices, setVoices] = useState<Array<{ voiceId: string; name: string; language?: string }>>([]);
    const [voicesLoading, setVoicesLoading] = useState(false);
    const [voicesError, setVoicesError] = useState('');
    const [voiceQuery, setVoiceQuery] = useState('');
    const [musicTracks, setMusicTracks] = useState<MusicTrack[]>([]);
    const [musicLoading, setMusicLoading] = useState(false);
    const [musicError, setMusicError] = useState('');
    const [avatarEnabled, setAvatarEnabled] = useState(false);
    const [avatarId, setAvatarId] = useState('');
    const [customAvatarImage, setCustomAvatarImage] = useState('');
    const [avatarPosition, setAvatarPosition] = useState<'left' | 'right'>('right');
    const [avatarScale, setAvatarScale] = useState(0.7);
    const [avatars, setAvatars] = useState<Array<{ id: string; name: string; language?: string; previewUrl?: string; category?: string }>>([]);
    const [avatarsLoading, setAvatarsLoading] = useState(false);
    const [avatarsError, setAvatarsError] = useState('');
    const [advancedSettings, setAdvancedSettings] = useState<AdvancedSettings>(defaultAdvancedSettings);
    const [brandAssets, setBrandAssets] = useState<Array<{ id: string; name: string; type: string; url: string }>>([]);
    const [brandAssetsLoaded, setBrandAssetsLoaded] = useState(false);

    const fetchJob = useCallback(async () => {
        try {
            const response = await jobsApi.getById(id);
            setJob(response as JobDetail);
            setError('');
        } catch (err) {
            // Only set error if we don't have a job yet, to avoid flashing error on poll processing
            setJob(prev => prev || null);
            if (!job) setError(t('jobDetail.notFound'));
        } finally {
            setLoading(false);
        }
    }, [id, t]); // Removed 'job' from dependency

    const [pollingAttempts, setPollingAttempts] = useState(0);
    const MAX_POLLING_ATTEMPTS = 600; // 30 minutes (3s interval)

    // Initial fetch
    useEffect(() => {
        if (id) fetchJob();
    }, [id, fetchJob]);

    // Polling effect
    useEffect(() => {
        if (!job || ['completed', 'failed', 'cancelled'].includes(job.status)) return;

        const interval = setInterval(() => {
            setPollingAttempts(prev => {
                if (prev >= MAX_POLLING_ATTEMPTS) {
                    clearInterval(interval);
                    setError('Job is taking longer than expected. Please check back later.');
                    return prev;
                }

                // Backoff logic
                const isSlow = prev > 100; // > 5 mins
                const isMedium = prev > 20; // > 1 min

                if (isSlow && prev % 3 !== 0) return prev + 1;
                if (isMedium && prev % 2 !== 0) return prev + 1;

                fetchJob();
                return prev + 1;
            });
        }, 3000);

        return () => clearInterval(interval);
    }, [job?.status, fetchJob]); // Only re-subscribe if status changes (or fetchJob changes, which satisfies linter)

    // Get video URL - prioritize signedUrl, fallback to videoUrl
    const getVideoUrl = () => {
        if (job?.signedUrl) return job.signedUrl;
        if (job?.videoUrl) return job.videoUrl;
        return null;
    };

    useEffect(() => {
        if (!job) return;
        // Map job values to advancedSettings
        setAdvancedSettings(prev => ({
            ...prev,
            audioSettings: {
                ...prev.audioSettings,
                musicId: (job as any)?.metadata?.musicId || prev.audioSettings.musicId,
                musicVolume: (job as any)?.metadata?.musicVolume ?? prev.audioSettings.musicVolume,
            },
            avatarConfig: {
                ...prev.avatarConfig,
                enabled: (job as any)?.metadata?.avatarConfig?.enabled ?? prev.avatarConfig.enabled,
                provider: (job as any)?.metadata?.avatarConfig?.provider || prev.avatarConfig.provider,
                avatarId: (job as any)?.metadata?.avatarConfig?.avatarId || prev.avatarConfig.avatarId,
                customAvatarImage: (job as any)?.metadata?.avatarConfig?.customAvatarImage || prev.avatarConfig.customAvatarImage,
                voiceId: (job as any)?.metadata?.avatarConfig?.voiceId || prev.avatarConfig.voiceId,
                position: (job as any)?.metadata?.avatarConfig?.position || prev.avatarConfig.position,
                scale: (job as any)?.metadata?.avatarConfig?.scale ?? prev.avatarConfig.scale,
                backgroundType: (job as any)?.metadata?.avatarConfig?.backgroundType || prev.avatarConfig.backgroundType,
            },
        }));
        // Keep legacy state for backward compatibility
        if (job.language) setApproveLanguage(job.language);
        if (job.style) setApproveStyle(job.style as typeof approveStyle);
        if (job.duration) setApproveDuration(job.duration);
        const engine = (job as any)?.metadata?.renderEngine;
        if (engine === 'remotion' || engine === 'ffmpeg') setApproveRenderEngine(engine);
        // Sync music and voice from job metadata
        if ((job as any)?.metadata?.musicId) setApproveMusicId((job as any).metadata.musicId);
        if ((job as any)?.metadata?.avatarConfig?.voiceId) setApproveVoiceId((job as any).metadata.avatarConfig.voiceId);
    }, [job]);

    useEffect(() => {
        if (job?.status !== 'awaiting_approval') return;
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
                setVoicesError(err instanceof Error ? err.message : 'Voices could not be loaded');
            } finally {
                if (active) setVoicesLoading(false);
            }
        };
        loadVoices();
        return () => {
            active = false;
        };
    }, [job?.status]);

    useEffect(() => {
        if (job?.status !== 'awaiting_approval') return;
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
                setMusicError(err instanceof Error ? err.message : 'Music could not be loaded');
            } finally {
                if (active) setMusicLoading(false);
            }
        };
        loadMusic();
        return () => {
            active = false;
        };
    }, [job?.status]);

    useEffect(() => {
        if (job?.status !== 'awaiting_approval' || brandAssetsLoaded) return;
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
                setBrandAssetsLoaded(true);
            } catch {
                if (!active) return;
                setBrandAssetsLoaded(true);
            }
        };
        loadBrandAssets();
        return () => {
            active = false;
        };
    }, [job?.status, brandAssetsLoaded]);

    useEffect(() => {
        if (job?.status !== 'awaiting_approval' || !avatarEnabled) return;
        let active = true;
        const loadAvatars = async () => {
            setAvatarsLoading(true);
            setAvatarsError('');
            try {
                const response = await higgsfieldApi.getAvatars();
                if (!active) return;
                setAvatars(response.avatars || []);
            } catch (err) {
                if (!active) return;
                setAvatarsError(err instanceof Error ? err.message : 'Avatars could not be loaded');
            } finally {
                if (active) setAvatarsLoading(false);
            }
        };
        loadAvatars();
        return () => {
            active = false;
        };
    }, [job?.status, avatarEnabled]);

    // Copy video URL to clipboard
    const copyVideoUrl = useCallback(() => {
        if (job?.videoUrl) {
            navigator.clipboard.writeText(job.videoUrl);
            setCopySuccess(true);
            setTimeout(() => setCopySuccess(false), 2000);
        }
    }, [job?.videoUrl]);

    const handleVideoError = useCallback(() => {
        const el = videoRef.current;
        const mediaError = el?.error;
        const code = mediaError?.code;
        const message =
            code === 1 ? 'Video yükleme iptal edildi' :
                code === 2 ? 'Ağ hatası: video yüklenemedi' :
                    code === 3 ? 'Video decode hatası (codec/stream)' :
                        code === 4 ? 'Video formatı desteklenmiyor' :
                            'Video oynatılamadı';
        setVideoError(message);
    }, []);

    // Get presigned download URL from MinIO
    const getDownloadUrl = useCallback(async () => {
        if (!job?.id) return;

        setDownloadLoading(true);
        try {
            const directUrl = getVideoUrl();
            if (directUrl) {
                setDownloadUrl(directUrl);
                const link = document.createElement('a');
                const withDownload = (() => {
                    try {
                        const u = new URL(directUrl);
                        u.searchParams.set('download', '1');
                        return u.toString();
                    } catch {
                        return directUrl;
                    }
                })();
                link.href = withDownload;
                link.download = `property-video-${job.id}.mp4`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                return;
            }

            const result = await storageApi.getVideoDownloadUrl(job.id);
            setDownloadUrl(result.url);
            // Auto-trigger download
            const link = document.createElement('a');
            link.href = result.url;
            link.download = `property-video-${job.id}.mp4`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } catch (err) {
            // Fallback to direct URL if MinIO presigned URL fails
            if (job.videoUrl) {
                const link = document.createElement('a');
                link.href = job.videoUrl;
                link.download = `property-video-${job.id}.mp4`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        } finally {
            setDownloadLoading(false);
        }
    }, [job?.id, job?.signedUrl, job?.videoUrl]);

    // Share on social media
    const shareOnSocial = useCallback((platform: string) => {
        if (!job?.videoUrl) return;

        const url = encodeURIComponent(job.videoUrl);
        const text = encodeURIComponent(job.previewData?.title || 'Check out this property video!');
        const shareUrls: Record<string, string> = {
            facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
            twitter: `https://twitter.com/intent/tweet?url=${url}&text=${text}`,
            linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
            whatsapp: `https://wa.me/?text=${text}%20${url}`,
        };

        if (shareUrls[platform]) {
            window.open(shareUrls[platform], '_blank', 'width=600,height=400');
        }
        setShowShareMenu(false);
    }, [job]);

    // Loading Skeleton
    if (loading) {
        return (
            <main className="min-h-screen px-4 py-8">
                <div className="max-w-6xl mx-auto">
                    <div className="animate-pulse">
                        <div className="h-8 w-48 bg-[var(--surface)] rounded mb-6"></div>
                        <div className="card p-8 rounded-xl">
                            <div className="aspect-video bg-[var(--surface)] rounded-lg mb-6"></div>
                            <div className="h-6 bg-[var(--surface)] rounded w-3/4 mb-4"></div>
                            <div className="h-4 bg-[var(--surface)] rounded w-1/2"></div>
                        </div>
                    </div>
                </div>
            </main>
        );
    }

    // Error State
    if (error || !job) {
        return (
            <main className="min-h-screen px-4 py-8 flex items-center justify-center">
                <div className="card p-12 text-center max-w-md rounded-xl">
                    <div className="text-6xl mb-4">😕</div>
                    <h2 className="text-2xl font-bold text-[var(--foreground)] mb-4">{t('jobDetail.notFound')}</h2>
                    <p className="text-[var(--text-secondary)] mb-6">{error}</p>
                    <div className="flex gap-4 justify-center">
                        <button
                            onClick={async () => {
                                try {
                                    setLoading(true);
                                    await jobsApi.retry(id);
                                    await fetchJob();
                                } catch (e) {
                                    setError('Retry failed');
                                } finally {
                                    setLoading(false);
                                }
                            }}
                            className="btn-primary"
                        >
                            {t('jobDetail.retry')}
                        </button>
                        <Link href={`/${locale}/jobs`} className="btn-ghost">
                            {t('jobDetail.backToJobs')}
                        </Link>
                    </div>
                </div>
            </main>
        );
    }

    const isCompleted = job.status === 'completed' && (job.videoUrl || getVideoUrl());
    const isProcessing = !['completed', 'failed', 'cancelled'].includes(job.status);
    const needsApproval = job.status === 'awaiting_approval';
    const imageCount = job.previewData?.images?.length || 0;
    const hasImages = imageCount > 0;
    const outputFormatLabel = '16:9 (Landscape)';
    const filteredVoices = voices.filter((voice) => {
        if (!voiceQuery.trim()) return true;
        const q = voiceQuery.trim().toLowerCase();
        return voice.name.toLowerCase().includes(q) || voice.voiceId.toLowerCase().includes(q);
    });

    const recommendedVoices = filteredVoices.filter((voice) => voice.language === approveLanguage);
    const otherVoices = filteredVoices.filter((voice) => voice.language !== approveLanguage);

    const handleApprove = async () => {
        setApproveLoading(true);
        setApproveError('');
        try {
            // Use advancedSettings for the payload
            const payload: any = {
                language: approveLanguage, // Keep for backward compatibility
                style: approveStyle, // Keep for backward compatibility
                duration: approveDuration,
                renderEngine: approveRenderEngine,
                // Advanced settings
                videoSettings: advancedSettings.videoSettings,
                audioSettings: {
                    ...advancedSettings.audioSettings,
                    musicId: advancedSettings.audioSettings.musicId || approveMusicId || undefined,
                    musicVolume: advancedSettings.audioSettings.musicId ? advancedSettings.audioSettings.musicVolume : undefined,
                },
                effectsSettings: advancedSettings.effectsSettings,
                introSettings: advancedSettings.introSettings,
                outroSettings: advancedSettings.outroSettings,
                brandSettings: advancedSettings.brandSettings,
                // Avatar config - use new format
                avatarConfig: advancedSettings.avatarConfig.enabled ? {
                    enabled: true,
                    provider: advancedSettings.avatarConfig.provider,
                    avatarId: advancedSettings.avatarConfig.avatarId,
                    customAvatarImage: advancedSettings.avatarConfig.customAvatarImage?.trim() || undefined,
                    voiceId: advancedSettings.avatarConfig.voiceId || approveVoiceId.trim() || undefined,
                    position: advancedSettings.avatarConfig.position,
                    scale: advancedSettings.avatarConfig.scale,
                    backgroundType: advancedSettings.avatarConfig.backgroundType,
                } : undefined,
                // Legacy fields for backward compatibility
                voiceId: approveVoiceId.trim() || undefined,
                musicId: approveMusicId || undefined,
                musicVolume: approveMusicId ? approveMusicVolume : undefined,
                avatar: advancedSettings.avatarConfig.enabled ? {
                    enabled: true,
                    avatarId: advancedSettings.avatarConfig.avatarId,
                    customAvatarImage: advancedSettings.avatarConfig.customAvatarImage?.trim() || undefined,
                    position: advancedSettings.avatarConfig.position,
                    scale: advancedSettings.avatarConfig.scale,
                } : undefined,
            };
            await jobsApi.approve(job.id, payload);
            await fetchJob();
        } catch (err) {
            setApproveError(err instanceof Error ? err.message : tJobs('failed'));
        } finally {
            setApproveLoading(false);
        }
    };

    return (
        <main className="min-h-screen px-4 py-8">
            <div className="max-w-6xl mx-auto">
                {/* Back Button */}
                <Link
                    href={`/${locale}/dashboard`}
                    className="inline-flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors mb-6 group"
                >
                    <svg className="w-4 h-4 transform group-hover:-translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                    {t('dashboard.viewAll') || 'Back to Dashboard'}
                </Link>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Main Content - Video Player */}
                    <div className="lg:col-span-2">
                        <div className="card p-6 mb-6 rounded-xl">
                            {/* Header with Status Badge */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                                <h1 className="text-xl sm:text-2xl font-bold text-[var(--foreground)] line-clamp-2">
                                    {job.previewData?.title || t('jobDetail.title')}
                                </h1>
                                <span className={`px-4 py-2 rounded-full text-sm font-medium border shrink-0 ${getStatusColor(job.status)}`}>
                                    {formatStatusLabel(job.status)}
                                </span>
                            </div>

                            {needsApproval && (
                                <div className="mb-6 p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                                    <h2 className="text-base font-semibold text-[var(--foreground)] mb-3">{tJobs('videoOptions')}</h2>
                                    {!hasImages && (
                                        <div className="mb-4 p-3 rounded-lg border border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-900/20 text-sm text-red-600 dark:text-red-300">
                                            {tJobs('noImages')}
                                        </div>
                                    )}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm text-[var(--text-muted)] mb-1">{tJobs('language')}</label>
                                            <select
                                                value={approveLanguage}
                                                onChange={(e) => setApproveLanguage(e.target.value as 'nl' | 'fr' | 'en')}
                                                className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                                            >
                                                <option value="nl">{tVideo('language.nl')}</option>
                                                <option value="fr">{tVideo('language.fr')}</option>
                                                <option value="en">{tVideo('language.en')}</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-sm text-[var(--text-muted)] mb-1">{tListing('style')}</label>
                                            <select
                                                value={approveStyle}
                                                onChange={(e) => setApproveStyle(e.target.value as typeof approveStyle)}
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
                                            <label className="block text-sm text-[var(--text-muted)] mb-1">{tJobs('duration')} ({approveDuration}s)</label>
                                            <input
                                                type="range"
                                                min="30"
                                                max="90"
                                                step="15"
                                                value={approveDuration}
                                                onChange={(e) => setApproveDuration(parseInt(e.target.value))}
                                                className="w-full"
                                            />
                                        </div>

                                    </div>

                                    <div className="mt-4">
                                        <label htmlFor="render-engine" className="block text-sm text-[var(--text-muted)] mb-1">Renderer</label>
                                        <select
                                            id="render-engine"
                                            value={approveRenderEngine}
                                            onChange={(e) => setApproveRenderEngine(e.target.value as 'ffmpeg' | 'remotion')}
                                            className="w-full bg-[var(--background)] text-[var(--foreground)] rounded-lg px-3 py-2 border border-[var(--border)] focus:ring-2 focus:ring-purple-500"
                                        >
                                            <option value="remotion">Remotion (Modern Ken Burns - Default)</option>
                                            <option value="ffmpeg">FFmpeg (Legacy)</option>
                                        </select>
                                        <p className="text-xs text-[var(--text-muted)] mt-1">
                                            Remotion seçilirse modern Ken Burns ve blur arka plan uygulanır.
                                        </p>
                                    </div>

                                    {/* Advanced Video Settings */}
                                    <AdvancedVideoSettings
                                        settings={advancedSettings}
                                        onChange={(newSettings) => {
                                            setAdvancedSettings(newSettings);
                                            // Sync music settings to legacy state for backward compatibility
                                            if (newSettings.audioSettings.musicId) {
                                                setApproveMusicId(newSettings.audioSettings.musicId);
                                            }
                                            if (newSettings.audioSettings.musicVolume !== undefined) {
                                                setApproveMusicVolume(newSettings.audioSettings.musicVolume);
                                            }
                                            // Sync avatar voice to legacy state
                                            if (newSettings.avatarConfig.voiceId) {
                                                setApproveVoiceId(newSettings.avatarConfig.voiceId);
                                            }
                                        }}
                                        brandAssets={brandAssets}
                                        onBrandAssetsChange={setBrandAssets}
                                        disabled={approveLoading || !hasImages}
                                    />

                                    <div className="mt-4 p-3 rounded-lg border border-[var(--border)] bg-[var(--background)]">
                                        <p className="text-sm text-[var(--foreground)] font-medium">{tJobs('outputFormat')}</p>
                                        <p className="text-xs text-[var(--text-muted)] mt-1">
                                            {outputFormatLabel}. {tJobs('outputFormatHelp')}
                                        </p>
                                    </div>


                                    <div className="mt-4">
                                        <button
                                            onClick={handleApprove}
                                            disabled={approveLoading || !hasImages}
                                            className="btn-primary inline-flex items-center gap-2 disabled:opacity-50"
                                        >
                                            {approveLoading ? tJobs('generating') : tJobs('generateVideo')}
                                        </button>
                                        {approveError && (
                                            <p className="mt-3 text-sm text-red-600 dark:text-red-400">{approveError}</p>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Video Player or Progress */}
                            {isCompleted ? (
                                <div className="relative aspect-video bg-black rounded-lg overflow-hidden shadow-lg">
                                    <video
                                        ref={videoRef}
                                        controls
                                        playsInline
                                        crossOrigin="anonymous"
                                        className="w-full h-full"
                                        poster={job.previewData?.images?.[0]?.url}
                                        preload="metadata"
                                        onError={handleVideoError}
                                    >
                                        {getVideoUrl() && (
                                            <source src={getVideoUrl() || undefined} type="video/mp4" />
                                        )}
                                        Your browser does not support the video tag.
                                    </video>
                                    {videoError && (
                                        <div className="absolute inset-x-0 bottom-0 p-3 bg-black/70 text-white text-sm">
                                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                                <span>{videoError}</span>
                                                {getVideoUrl() ? (
                                                    <a
                                                        href={getVideoUrl() || undefined}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="underline"
                                                    >
                                                        Videoyu aç
                                                    </a>
                                                ) : null}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : isProcessing ? (
                                <div className="aspect-video bg-gradient-to-br from-purple-500/10 to-pink-500/10 dark:from-purple-900/30 dark:to-pink-900/30 rounded-lg flex flex-col items-center justify-center p-8">
                                    <div className="relative w-24 h-24 sm:w-32 sm:h-32 mb-6">
                                        <div className="absolute inset-0 rounded-full border-4 border-purple-500/20"></div>
                                        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-purple-500 animate-spin"></div>
                                        <div className="absolute inset-4 rounded-full bg-purple-500/10 flex items-center justify-center">
                                            <span className="text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
                                                {job.metadata?.progress || 0}%
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-lg sm:text-xl font-semibold text-[var(--foreground)] mb-2 text-center">
                                        {t('jobDetail.videoProcessing')}
                                    </p>
                                    <p className="text-[var(--text-secondary)] text-center text-sm sm:text-base">
                                        {job.metadata?.message || formatStatusLabel(job.status)}
                                    </p>
                                </div>
                            ) : (
                                <div className="aspect-video bg-gradient-to-br from-red-500/10 to-orange-500/10 dark:from-red-900/30 dark:to-orange-900/30 rounded-lg flex items-center justify-center">
                                    <div className="text-center p-4">
                                        <div className="text-5xl sm:text-6xl mb-4">❌</div>
                                        <p className="text-lg sm:text-xl font-semibold text-[var(--foreground)] mb-2">
                                            {job.status === 'failed' ? 'Video Generation Failed' : 'Video Cancelled'}
                                        </p>
                                        {job.errorMessage && (
                                            <p className="text-[var(--text-secondary)] text-sm sm:text-base">{job.errorMessage}</p>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Action Buttons */}
                            {isCompleted && (
                                <div className="flex flex-wrap gap-2 sm:gap-3 mt-6">
                                    <button
                                        onClick={getDownloadUrl}
                                        disabled={downloadLoading}
                                        className="btn-primary inline-flex items-center gap-2 flex-1 sm:flex-none justify-center text-sm sm:text-base disabled:opacity-50"
                                    >
                                        {downloadLoading ? (
                                            <svg className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                            </svg>
                                        ) : (
                                            <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                            </svg>
                                        )}
                                        <span className="hidden sm:inline">{downloadLoading ? t('jobDetail.preparing') : t('jobDetail.download')}</span>
                                        <span className="sm:hidden">{downloadLoading ? '...' : 'Download'}</span>
                                    </button>
                                    {getVideoUrl() || job.videoUrl ? (
                                        <a
                                            href={getVideoUrl() || job.videoUrl || undefined}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn-secondary inline-flex items-center gap-2 text-sm sm:text-base"
                                        >
                                            <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                            </svg>
                                            <span className="hidden sm:inline">{t('jobDetail.watchVideo')}</span>
                                        </a>
                                    ) : null}
                                    <button
                                        onClick={copyVideoUrl}
                                        className="btn-ghost inline-flex items-center gap-2 relative text-sm sm:text-base"
                                    >
                                        <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                        </svg>
                                        <span className="hidden sm:inline">{copySuccess ? t('jobDetail.linkCopied') : t('jobDetail.copyLink')}</span>
                                    </button>
                                    <div className="relative">
                                        <button
                                            onClick={() => setShowShareMenu(!showShareMenu)}
                                            className="btn-ghost inline-flex items-center gap-2 text-sm sm:text-base"
                                        >
                                            <svg className="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                                            </svg>
                                            <span className="hidden sm:inline">{t('jobDetail.share')}</span>
                                        </button>
                                        {showShareMenu && (
                                            <div className="absolute right-0 mt-2 w-48 card rounded-lg shadow-xl z-50">
                                                <div className="py-2">
                                                    {['facebook', 'twitter', 'linkedin', 'whatsapp'].map((platform) => (
                                                        <button
                                                            key={platform}
                                                            onClick={() => shareOnSocial(platform)}
                                                            className="w-full px-4 py-2 text-left hover:bg-[var(--surface)] flex items-center gap-3 text-[var(--foreground)]"
                                                        >
                                                            <span className="text-xl">
                                                                {platform === 'facebook' && '📘'}
                                                                {platform === 'twitter' && '🐦'}
                                                                {platform === 'linkedin' && '💼'}
                                                                {platform === 'whatsapp' && '💬'}
                                                            </span>
                                                            {platform.charAt(0).toUpperCase() + platform.slice(1)}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Property Details */}
                        {job.previewData && (
                            <div className="card p-6 rounded-xl">
                                <h2 className="text-lg font-semibold text-[var(--foreground)] mb-4">{t('jobDetail.property')}</h2>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                                    {job.previewData.price && (
                                        <div className="text-center p-3 bg-[var(--surface)] rounded-lg">
                                            <p className="text-lg sm:text-2xl font-bold text-purple-600 dark:text-purple-400">
                                                €{job.previewData.price.toLocaleString()}
                                            </p>
                                            <p className="text-xs text-[var(--text-muted)] mt-1">Price</p>
                                        </div>
                                    )}
                                    {job.previewData.bedrooms && (
                                        <div className="text-center p-3 bg-[var(--surface)] rounded-lg">
                                            <p className="text-lg sm:text-2xl font-bold text-purple-600 dark:text-purple-400">
                                                {job.previewData.bedrooms}
                                            </p>
                                            <p className="text-xs text-[var(--text-muted)] mt-1">Bedrooms</p>
                                        </div>
                                    )}
                                    {job.previewData.bathrooms && (
                                        <div className="text-center p-3 bg-[var(--surface)] rounded-lg">
                                            <p className="text-lg sm:text-2xl font-bold text-purple-600 dark:text-purple-400">
                                                {job.previewData.bathrooms}
                                            </p>
                                            <p className="text-xs text-[var(--text-muted)] mt-1">Bathrooms</p>
                                        </div>
                                    )}
                                    {job.previewData.area && (
                                        <div className="text-center p-3 bg-[var(--surface)] rounded-lg">
                                            <p className="text-lg sm:text-2xl font-bold text-purple-600 dark:text-purple-400">
                                                {job.previewData.area}m²
                                            </p>
                                            <p className="text-xs text-[var(--text-muted)] mt-1">Living Area</p>
                                        </div>
                                    )}
                                </div>
                                {job.previewData.description && (
                                    <p className="text-[var(--text-secondary)] mt-4 text-sm leading-relaxed line-clamp-3">
                                        {job.previewData.description}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Sidebar - Job Info */}
                    <div className="lg:col-span-1">
                        <div className="card p-6 sticky top-24 rounded-xl">
                            <h2 className="text-lg font-semibold text-[var(--foreground)] mb-4">{t('jobDetail.status')}</h2>

                            {/* Progress Bar for Processing */}
                            {isProcessing && (
                                <div className="mb-6">
                                    <div className="flex justify-between text-sm mb-2">
                                        <span className="text-[var(--text-secondary)]">{t('jobDetail.progress')}</span>
                                        <span className="text-[var(--foreground)] font-medium">{job.metadata?.progress || 0}%</span>
                                    </div>
                                    <div className="w-full bg-[var(--surface)] rounded-full h-2 overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
                                            style={{ width: `${job.metadata?.progress || 0}%` }}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Job Metadata */}
                            <div className="space-y-4">
                                <div>
                                    <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">
                                        {t('jobDetail.created')}
                                    </p>
                                    <p className="text-[var(--foreground)] text-sm">
                                        {new Date(job.createdAt).toLocaleDateString(locale === 'nl' ? 'nl-NL' : 'en-US', {
                                            year: 'numeric',
                                            month: 'short',
                                            day: 'numeric',
                                            hour: '2-digit',
                                            minute: '2-digit'
                                        })}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">
                                        {t('jobDetail.source')}
                                    </p>
                                    <a
                                        href={job.sourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 text-sm break-all block"
                                    >
                                        {job.sourceUrl.length > 50 ? `${job.sourceUrl.substring(0, 50)}...` : job.sourceUrl}
                                    </a>
                                </div>
                                <div>
                                    <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider mb-1">
                                        Job ID
                                    </p>
                                    <p className="text-[var(--foreground)] text-xs font-mono bg-[var(--surface)] px-2 py-1 rounded break-all">
                                        {job.id}
                                    </p>
                                </div>
                            </div>

                            {/* Property Images Gallery */}
                            {job.previewData?.images && job.previewData.images.length > 0 && (
                                <div className="mt-6">
                                    <h3 className="text-sm font-semibold text-[var(--foreground)] mb-3">
                                        Property Images ({job.previewData.images.length})
                                    </h3>
                                    <div className="grid grid-cols-3 gap-2">
                                        {job.previewData.images.slice(0, 6).map((image, index) => (
                                            <a
                                                key={index}
                                                href={image.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="aspect-square rounded-lg overflow-hidden hover:ring-2 hover:ring-purple-500 transition-all"
                                            >
                                                <img
                                                    src={image.url}
                                                    alt={`Property ${index + 1}`}
                                                    className="w-full h-full object-cover"
                                                />
                                            </a>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Story Script Section */}
                            {job.storyScript && (
                                <div className="mt-6">
                                    <h3 className="text-sm font-semibold text-[var(--foreground)] mb-3">
                                        Generated Story Script
                                    </h3>
                                    <div className="bg-[var(--surface)] p-4 rounded-lg text-sm text-[var(--text-secondary)] whitespace-pre-wrap max-h-60 overflow-y-auto border border-[var(--border)]">
                                        {job.storyScript}
                                    </div>
                                </div>
                            )}

                            {/* Retry Button for Failed Jobs */}
                            {job.status === 'failed' && (
                                <button
                                    onClick={async () => {
                                        try {
                                            setLoading(true);
                                            await jobsApi.retry(job.id);
                                            await fetchJob();
                                        } catch (e) {
                                            // Silent fail or toast
                                        } finally {
                                            setLoading(false);
                                        }
                                    }}
                                    className="w-full btn-primary mt-6"
                                >
                                    {t('jobDetail.retry')}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}
