/**
 * Job Metrics and Monitoring Utilities
 * Tracks performance, success rates, and system health
 */

export interface JobMetrics {
  totalJobs: number;
  completedJobs: number;
  failedJobs: number;
  cancelledJobs: number;
  activeJobs: number;
  averageGenerationTimeMs: number;
  successRate: number;
  failureRate: number;
  averageStageDurations: {
    scraping: number;
    story: number;
    tts: number;
    subtitles: number;
    render: number;
  };
  errorsByType: Record<string, number>;
  averageRetries: number;
}

export interface StageTiming {
  startedAt?: number;
  completedAt?: number;
  duration?: number;
}

export interface JobTiming {
  scrapeStartedAtMs?: number;
  scrapeCompletedAtMs?: number;
  generationStartedAtMs?: number;
  storyStartedAtMs?: number;
  storyCompletedAtMs?: number;
  ttsStartedAtMs?: number;
  ttsCompletedAtMs?: number;
  subtitlesStartedAtMs?: number;
  subtitlesCompletedAtMs?: number;
  renderStartedAtMs?: number;
  renderCompletedAtMs?: number;
  generationCompletedAtMs?: number;
  failedAtMs?: number;
}

export class JobMetricsCollector {
  private timings: Map<string, JobTiming> = new Map();
  private errors: Map<string, number> = new Map();
  private retryCounts: Map<string, number> = new Map();

  /**
   * Record job timing for analytics
   */
  recordJobTiming(jobId: string, timing: JobTiming): void {
    this.timings.set(jobId, timing);
  }

  /**
   * Record error for failure analysis
   */
  recordError(error: Error | string): void {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorType = this.classifyError(errorMessage);

    this.errors.set(errorType, (this.errors.get(errorType) || 0) + 1);
  }

  /**
   * Record retry count for job
   */
  recordRetry(jobId: string, retryCount: number): void {
    this.retryCounts.set(jobId, retryCount);
  }

  /**
   * Calculate aggregate metrics from collected data
   */
  calculateMetrics(): JobMetrics {
    const totalJobs = this.timings.size;
    const completedJobs = Array.from(this.timings.values()).filter(
      t => t.generationCompletedAtMs
    ).length;
    const failedJobs = Array.from(this.timings.values()).filter(
      t => t.failedAtMs
    ).length;
    const cancelledJobs = 0; // Track separately if needed

    const activeJobs = totalJobs - completedJobs - failedJobs - cancelledJobs;

    const successRate = totalJobs > 0 ? (completedJobs / totalJobs) * 100 : 0;
    const failureRate = totalJobs > 0 ? (failedJobs / totalJobs) * 100 : 0;

    const averageGenerationTimeMs = this.calculateAverageGenerationTime();

    return {
      totalJobs,
      completedJobs,
      failedJobs,
      cancelledJobs,
      activeJobs,
      averageGenerationTimeMs,
      successRate,
      failureRate,
      averageStageDurations: this.calculateAverageStageDurations(),
      errorsByType: Object.fromEntries(this.errors),
      averageRetries: this.calculateAverageRetries(),
    };
  }

  /**
   * Get timing summary for a specific job
   */
  getJobTimingSummary(jobId: string): string | null {
    const timing = this.timings.get(jobId);
    if (!timing) return null;

    const formatMs = (ms?: number) =>
      ms !== undefined ? `${(ms / 1000).toFixed(2)}s` : 'N/A';

    const stages = [
      { name: 'Scraping', start: timing.scrapeStartedAtMs, end: timing.scrapeCompletedAtMs },
      { name: 'Story', start: timing.storyStartedAtMs, end: timing.storyCompletedAtMs },
      { name: 'TTS', start: timing.ttsStartedAtMs, end: timing.ttsCompletedAtMs },
      { name: 'Subtitles', start: timing.subtitlesStartedAtMs, end: timing.subtitlesCompletedAtMs },
      { name: 'Render', start: timing.renderStartedAtMs, end: timing.renderCompletedAtMs },
    ];

    const summary = stages
      .map(stage => {
        const duration = stage.start && stage.end ? stage.end - stage.start : undefined;
        return `${stage.name}: ${formatMs(duration)}`;
      })
      .join(' | ');

    const totalDuration =
      timing.generationStartedAtMs && timing.generationCompletedAtMs
        ? timing.generationCompletedAtMs - timing.generationStartedAtMs
        : undefined;

    return `Job ${jobId} - ${summary} | Total: ${formatMs(totalDuration)}`;
  }

  /**
   * Check if job performance is degraded
   */
  isPerformanceDegraded(thresholdMs: number = 60000): boolean {
    const avgTime = this.calculateAverageGenerationTime();
    return avgTime > thresholdMs;
  }

  /**
   * Get top occurring errors
   */
  getTopErrors(limit: number = 10): Array<{ error: string; count: number }> {
    return Array.from(this.errors.entries())
      .map(([error, count]) => ({ error, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  /**
   * Calculate average generation time across completed jobs
   */
  private calculateAverageGenerationTime(): number {
    const completedJobs = Array.from(this.timings.values()).filter(
      t => t.generationStartedAtMs && t.generationCompletedAtMs
    );

    if (completedJobs.length === 0) return 0;

    const totalTime = completedJobs.reduce((sum, t) => {
      const duration =
        (t.generationCompletedAtMs || 0) - (t.generationStartedAtMs || 0);
      return sum + duration;
    }, 0);

    return totalTime / completedJobs.length;
  }

  /**
   * Calculate average duration for each pipeline stage
   */
  private calculateAverageStageDurations() {
    const stages: Array<keyof JobTiming> = [
      ['scrapeStartedAtMs', 'scrapeCompletedAtMs'],
      ['storyStartedAtMs', 'storyCompletedAtMs'],
      ['ttsStartedAtMs', 'ttsCompletedAtMs'],
      ['subtitlesStartedAtMs', 'subtitlesCompletedAtMs'],
      ['renderStartedAtMs', 'renderCompletedAtMs'],
    ] as any;

    const stageNames = ['scraping', 'story', 'tts', 'subtitles', 'render'];
    const result: Record<string, number> = {};

    stages.forEach((stage, index) => {
      const [startKey, endKey] = stage;
      const durations = Array.from(this.timings.values())
        .map(t => {
          const start = t[startKey as keyof JobTiming] as number | undefined;
          const end = t[endKey as keyof JobTiming] as number | undefined;
          return start && end ? end - start : undefined;
        })
        .filter((d): d is number => d !== undefined);

      result[stageNames[index]] = durations.length > 0
        ? durations.reduce((sum, d) => sum + d, 0) / durations.length
        : 0;
    });

    return result as any;
  }

  /**
   * Calculate average retry count
   */
  private calculateAverageRetries(): number {
    if (this.retryCounts.size === 0) return 0;
    const totalRetries = Array.from(this.retryCounts.values()).reduce((sum, count) => sum + count, 0);
    return totalRetries / this.retryCounts.size;
  }

  /**
   * Classify error into categories for tracking
   */
  private classifyError(errorMessage: string): string {
    const lowerMessage = errorMessage.toLowerCase();

    if (lowerMessage.includes('timeout')) return 'timeout';
    if (lowerMessage.includes('network') || lowerMessage.includes('econn')) return 'network_error';
    if (lowerMessage.includes('api') || lowerMessage.includes('http')) return 'api_error';
    if (lowerMessage.includes('tts') || lowerMessage.includes('voice')) return 'tts_error';
    if (lowerMessage.includes('render') || lowerMessage.includes('ffmpeg')) return 'render_error';
    if (lowerMessage.includes('scrape') || lowerMessage.includes('puppeteer')) return 'scraping_error';
    if (lowerMessage.includes('storage') || lowerMessage.includes('minio') || lowerMessage.includes('s3')) {
      return 'storage_error';
    }
    if (lowerMessage.includes('memory') || lowerMessage.includes('oom')) return 'memory_error';
    if (lowerMessage.includes('validation') || lowerMessage.includes('invalid')) return 'validation_error';

    return 'other_error';
  }

  /**
   * Clear old metrics to prevent memory leaks
   */
  clearMetrics(olderThanMs: number = 24 * 60 * 60 * 1000): void {
    const cutoff = Date.now() - olderThanMs;

    for (const [jobId, timing] of this.timings.entries()) {
      const jobTime = timing.generationStartedAtMs || timing.scrapeStartedAtMs || 0;
      if (jobTime < cutoff) {
        this.timings.delete(jobId);
        this.retryCounts.delete(jobId);
      }
    }
  }

  /**
   * Reset all metrics
   */
  reset(): void {
    this.timings.clear();
    this.errors.clear();
    this.retryCounts.clear();
  }
}

/**
 * Global metrics collector instance
 */
export const jobMetricsCollector = new JobMetricsCollector();

/**
 * Enhanced logger with structured output
 */
export class JobLogger {
  constructor(private readonly context: string) {}

  private formatMessage(message: string, meta?: Record<string, unknown>): string {
    const timestamp = new Date().toISOString();
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
    return `[${timestamp}] [${this.context}]${metaStr} ${message}`;
  }

  info(message: string, meta?: Record<string, unknown>): void {
    console.log(this.formatMessage(message, meta));
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    console.warn(this.formatMessage(message, meta));
  }

  error(message: string, error?: Error | unknown, meta?: Record<string, unknown>): void {
    const errorMeta = {
      ...meta,
      error: error instanceof Error ? {
        message: error.message,
        stack: error.stack,
        name: error.name,
      } : error,
    };
    console.error(this.formatMessage(message, errorMeta));
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    if (process.env.NODE_ENV === 'development') {
      console.debug(this.formatMessage(message, meta));
    }
  }
}

/**
 * Create a logger for a specific context
 */
export function createJobLogger(context: string): JobLogger {
  return new JobLogger(context);
}
