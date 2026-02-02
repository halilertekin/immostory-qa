'use client';

import { useTranslation } from '@/lib/i18n/client';

type JobCreatorCardProps = {
  jobUrl: string;
  loading: boolean;
  previewLoading: boolean;
  error: string;
  onUrlChange: (value: string) => void;
  onPreview: () => void;
};

export default function JobCreatorCard({
  jobUrl,
  loading,
  previewLoading,
  error,
  onUrlChange,
  onPreview,
}: JobCreatorCardProps) {
  const { t } = useTranslation('videoJobs');

  const isLoading = loading || previewLoading;

  return (
    <div className="card p-6 mb-8 bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 border-purple-200 dark:border-purple-800/50">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
          <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        <div>
          <h2 className="text-xl font-semibold text-[var(--foreground)]">{t('title')}</h2>
          <p className="text-sm text-[var(--text-secondary)]">{t('pasteUrl')}</p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <input
          className="glass-input w-full"
          placeholder={t('urlPlaceholder')}
          value={jobUrl}
          onChange={(event) => onUrlChange(event.target.value)}
          disabled={isLoading}
        />
        <button
          className="btn-primary whitespace-nowrap flex items-center justify-center gap-2"
          onClick={onPreview}
          disabled={isLoading || !jobUrl.trim()}
        >
          {isLoading ? (
            <>
              <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              {previewLoading ? t('previewLoading') : t('generating')}
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
              {t('preview')}
            </>
          )}
        </button>
      </div>

      <p className="mt-3 text-xs text-[var(--text-secondary)]">
        Supported: immoweb.be, zimmo.be, immoscoop.be
      </p>

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50">
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      )}
    </div>
  );
}
