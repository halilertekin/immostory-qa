'use client';

import { useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { jobsApi } from '@/lib/api';
import { AdvancedVideoSettings, defaultAdvancedSettings } from '@/components/video-settings';
import type { AdvancedSettings } from '@/components/video-settings';

export default function PreviewPage() {
  const searchParams = useSearchParams();
  const urlParam = searchParams.get('url');

  const [url, setUrl] = useState(urlParam || '');
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState<'nl' | 'fr' | 'en'>('nl');
  const [style, setStyle] = useState<'modern' | 'classic' | 'luxury' | 'minimalist' | 'dynamic'>('modern');
  const [duration, setDuration] = useState(45);
  const [renderEngine, setRenderEngine] = useState<'ffmpeg' | 'remotion'>('remotion');
  const [advancedSettings, setAdvancedSettings] = useState<AdvancedSettings>(defaultAdvancedSettings);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPreview(null);

    if (!url.trim()) {
      setError('URL is required');
      return;
    }

    try {
      setLoading(true);
      const result = await jobsApi.preview(url);
      setPreview(result);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch preview');
    } finally {
      setLoading(false);
    }
  }, [url]);

  const handleApprove = async () => {
    if (!preview?.jobId) return;

    try {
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

      await jobsApi.approve(preview.jobId, {
        language,
        style,
        duration,
        renderEngine,
        videoSettings: advancedSettings.videoSettings,
        audioSettings: advancedSettings.audioSettings,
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

      // Redirect to job detail page
      window.location.href = `/en/jobs/${preview.jobId}`;
    } catch (err: any) {
      setError(err.message || 'Failed to approve job');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="max-w-4xl mx-auto py-8 px-4">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/en/jobs"
            className="text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            ← Back to Jobs
          </Link>
          <h1 className="text-3xl font-bold mt-4 text-gray-900 dark:text-white">
            Create Video from Listing
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Enter a listing URL to preview and generate a video
          </p>
        </div>

        {/* URL Input Form */}
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 mb-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="url" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Listing URL
              </label>
              <input
                type="url"
                id="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.immoscoop.be/project/..."
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                required
              />
              <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                Supported: Immoweb, Zimmo, Immoscoop
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors"
            >
              {loading ? 'Loading...' : 'Preview Listing'}
            </button>
          </form>

          {error && (
            <div className="mt-4 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
              <p className="text-red-800 dark:text-red-300">{error}</p>
            </div>
          )}
        </div>

        {/* Preview Results */}
        {preview && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <h2 className="text-2xl font-bold mb-4 text-gray-900 dark:text-white">
              Preview
            </h2>

            {/* Listing Details */}
            <div className="space-y-4 mb-6">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {preview.listing?.title || 'Property Title'}
                </h3>
                <p className="text-gray-600 dark:text-gray-400 mt-1">
                  {preview.listing?.description?.substring(0, 200)}...
                </p>
              </div>

              {preview.listing?.images && preview.listing.images.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Images ({preview.listing.images.length})
                  </h4>
                  <div className="grid grid-cols-4 gap-2">
                    {preview.listing.images.slice(0, 8).map((img: any, idx: number) => (
                      <img
                        key={idx}
                        src={img.url || img}
                        alt={`Image ${idx + 1}`}
                        className="w-full h-24 object-cover rounded"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="font-medium text-gray-700 dark:text-gray-300">Price:</span>
                  <span className="ml-2 text-gray-900 dark:text-white">
                    {preview.listing?.price || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="font-medium text-gray-700 dark:text-gray-300">City:</span>
                  <span className="ml-2 text-gray-900 dark:text-white">
                    {preview.listing?.city || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="font-medium text-gray-700 dark:text-gray-300">Bedrooms:</span>
                  <span className="ml-2 text-gray-900 dark:text-white">
                    {preview.listing?.bedrooms || 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="font-medium text-gray-700 dark:text-gray-300">Type:</span>
                  <span className="ml-2 text-gray-900 dark:text-white">
                    {preview.listing?.propertyType || 'N/A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Video Settings */}
            <div className="border-t border-gray-200 dark:border-gray-700 pt-6 mb-6 space-y-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                Video Settings
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Language
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as 'nl' | 'fr' | 'en')}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="nl">Dutch (NL)</option>
                    <option value="fr">French (FR)</option>
                    <option value="en">English (EN)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Style
                  </label>
                  <select
                    value={style}
                    onChange={(e) => setStyle(e.target.value as typeof style)}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="modern">Modern</option>
                    <option value="classic">Classic</option>
                    <option value="luxury">Luxury</option>
                    <option value="minimalist">Minimalist</option>
                    <option value="dynamic">Dynamic</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Duration ({duration}s)
                  </label>
                  <input
                    type="range"
                    min="30"
                    max="90"
                    step="15"
                    value={duration}
                    onChange={(e) => setDuration(parseInt(e.target.value, 10))}
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Render Engine
                  </label>
                  <select
                    value={renderEngine}
                    onChange={(e) => setRenderEngine(e.target.value as 'ffmpeg' | 'remotion')}
                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value="remotion">Remotion (Recommended)</option>
                    <option value="ffmpeg">FFmpeg (Legacy)</option>
                  </select>
                </div>
              </div>

              <AdvancedVideoSettings
                settings={advancedSettings}
                onChange={setAdvancedSettings}
              />
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={handleApprove}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
              >
                Approve & Generate Video
              </button>
              <button
                onClick={() => setPreview(null)}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
