import type { VideoJob } from '@/lib/types';

type JobStatusCardProps = {
  job: VideoJob;
  progress: number;
};

const isSignedUrlValid = (job: VideoJob) => {
  if (!job.signedUrl) return false;
  if (!job.signedUrlExpiresAt) return true;
  const expiresAt = new Date(job.signedUrlExpiresAt);
  return Number.isFinite(expiresAt.getTime()) && expiresAt > new Date();
};

const getStatusLabel = (status: VideoJob['status']) => {
  const labels: Record<VideoJob['status'], string> = {
    pending: 'Queued',
    scraping: 'Fetching Data',
    awaiting_approval: 'Ready for Approval',
    generating_story: 'Creating Script',
    generating_voice: 'Generating Voice',
    generating_subtitles: 'Creating Subtitles',
    rendering: 'Rendering Video',
    uploading: 'Uploading',
    completed: 'Completed',
    failed: 'Failed',
    cancelled: 'Cancelled',
  };
  return labels[status] || status;
};

const getStatusColor = (status: VideoJob['status']) => {
  switch (status) {
    case 'completed':
      return 'text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900/30';
    case 'failed':
      return 'text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30';
    default:
      return 'text-purple-600 dark:text-purple-400 bg-purple-100 dark:bg-purple-900/30';
  }
};

export default function JobStatusCard({ job, progress }: JobStatusCardProps) {
  const showDownload = isSignedUrlValid(job);

  return (
    <div className="card p-6 mb-8 border-purple-200 dark:border-purple-800/50">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
            {job.status === 'completed' ? (
              <svg className="w-5 h-5 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            ) : job.status === 'failed' ? (
              <svg className="w-5 h-5 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-purple-600 dark:text-purple-400 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            )}
          </div>
          <div>
            <h3 className="text-lg font-semibold text-[var(--foreground)]">Video Generation</h3>
            <p className="text-sm text-[var(--text-secondary)]">Job ID: {job.id.slice(0, 8)}...</p>
          </div>
        </div>
        <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(job.status)}`}>
          {getStatusLabel(job.status)}
        </span>
      </div>

      {/* Progress bar */}
      <div className="mb-2">
        <div className="w-full h-2 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
      <p className="text-sm text-[var(--text-secondary)]">{progress}% complete</p>

      {/* Video Player Preview */}
      {showDownload && (
        <div className="mt-4 mb-2">
          <video
            className="w-full rounded-lg border border-gray-200 dark:border-gray-700"
            src={job.signedUrl || undefined}
            controls
            playsInline
            preload="metadata"
            style={{ maxHeight: '400px' }}
          >
            Your browser does not support the video tag.
          </video>
        </div>
      )}

      {/* Download button */}
      {showDownload && (
        <a
          className="btn-primary inline-flex items-center gap-2 mt-2"
          href={job.signedUrl || undefined}
          target="_blank"
          rel="noreferrer"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Download Video
        </a>
      )}

      {/* Error message */}
      {job.status === 'failed' && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50">
          <p className="text-sm text-red-600 dark:text-red-400">
            {job.errorMessage || 'An error occurred while processing your request'}
          </p>
        </div>
      )}
    </div>
  );
}
