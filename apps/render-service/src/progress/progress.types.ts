/**
 * Progress callback types for render service
 * Defines interfaces for real-time progress reporting
 */

/**
 * Progress update message sent from render-service to backend
 */
export interface ProgressUpdate {
  /** Job ID */
  jobId: string;
  /** Progress percentage (0-100) */
  progress: number;
  /** Current processing stage */
  stage: RenderStage;
  /** Human-readable message */
  message: string;
  /** Timestamp of the update */
  timestamp: number;
  /** Optional additional metadata */
  metadata?: ProgressMetadata;
}

/**
 * Render processing stages
 */
export type RenderStage =
  | 'queued'
  | 'preparing'
  | 'downloading_assets'
  | 'generating_audio'
  | 'rendering_video'
  | 'compositing'
  | 'encoding'
  | 'uploading'
  | 'completed'
  | 'failed'
  | 'cancelled';

/**
 * Progress metadata with stage-specific details
 */
export interface ProgressMetadata {
  /** Current step details */
  step?: {
    stage: string;
    message: string;
    data?: Record<string, unknown>;
  };
  /** Render statistics */
  stats?: {
    framesRendered?: number;
    totalFrames?: number;
    fps?: number;
    estimatedTimeRemainingMs?: number;
    elapsedTimeMs?: number;
    renderTimeMs?: number;
    [key: string]: unknown;
  };
  /** Error details (if stage is 'failed') */
  error?: {
    code: string;
    message: string;
    stack?: string;
  };
  /** Worker information */
  worker?: {
    id: string;
    renderCount: number;
  };
}

/**
 * Progress callback function type
 */
export type ProgressCallback = (update: ProgressUpdate) => void | Promise<void>;

/**
 * Progress reporter interface
 * Note: jobId is provided when creating the reporter, so it's omitted from report calls
 */
export interface ProgressReporter {
  /** Report a progress update (jobId is already bound) */
  report(update: Omit<ProgressUpdate, 'timestamp' | 'jobId'>): Promise<void>;
  /** Report completion */
  complete(result?: Record<string, unknown>): Promise<void>;
  /** Report failure */
  fail(error: Error | string, code?: string): Promise<void>;
}

/**
 * Configuration for progress reporting
 */
export interface ProgressConfig {
  /** Minimum interval between progress updates (ms) */
  minIntervalMs: number;
  /** Whether to include detailed stats */
  includeStats: boolean;
  /** Queue name for progress updates */
  queueName: string;
}

/**
 * Default progress configuration
 */
export const DEFAULT_PROGRESS_CONFIG: ProgressConfig = {
  minIntervalMs: 500, // Throttle updates to max 2 per second
  includeStats: true,
  queueName: 'render-progress',
};
