import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueueService } from './queue.service';
import { JobsService } from '../jobs/jobs.service';
import { JobStatus } from '@dakdak/shared';

/**
 * Progress update message from render-service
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
 * Consumer for render progress updates from render-service
 * Listens on 'render-progress' queue and updates job status
 */
@Injectable()
export class ProgressConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProgressConsumer.name);
  private readonly queueName = 'render-progress';
  private isConsuming = false;
  private consumerTag: string | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly queue: QueueService,
    private readonly jobsService: JobsService,
  ) {
    this.logger.log('ProgressConsumer initialized');
  }

  async onModuleInit(): Promise<void> {
    // Wait for QueueService to be ready before starting consumption
    await this.waitForQueueAndStartConsuming();
  }

  async onModuleDestroy(): Promise<void> {
    this.logger.log('ProgressConsumer shutting down...');
    this.isConsuming = false;
    // Note: Actual consumer cancellation is handled by QueueService disconnect
  }

  /**
   * Wait for QueueService to connect before starting consumption
   */
  private async waitForQueueAndStartConsuming(): Promise<void> {
    const maxWaitTime = 60000; // 60 seconds max wait
    const checkInterval = 500; // Check every 500ms
    let elapsedTime = 0;

    this.logger.log('Waiting for QueueService to connect before consuming progress updates...');

    while (elapsedTime < maxWaitTime) {
      if (this.queue.isReady()) {
        this.logger.log(`✓ QueueService connected after ${(elapsedTime / 1000).toFixed(1)}s`);
        try {
          await this.startConsuming();
          return;
        } catch (error) {
          this.logger.error('Failed to start consuming progress updates:', error);
          return;
        }
      }

      await new Promise(resolve => setTimeout(resolve, checkInterval));
      elapsedTime += checkInterval;

      if (elapsedTime > 0 && elapsedTime % 5000 === 0) {
        this.logger.log(`Still waiting for QueueService connection... (${(elapsedTime / 1000).toFixed(1)}s elapsed)`);
      }
    }

    this.logger.error(`❌ Timeout: QueueService did not connect within ${maxWaitTime / 1000}s`);
  }

  /**
   * Start consuming progress updates from render-progress queue
   */
  private async startConsuming(): Promise<void> {
    if (this.isConsuming) {
      this.logger.warn('Already consuming progress updates, skipping...');
      return;
    }

    this.logger.log(`-> Starting to consume from ${this.queueName} queue...`);

    try {
      await this.queue.consume(
        this.queueName,
        async (data: ProgressUpdate) => {
          await this.handleProgressUpdate(data);
        },
        10, // Prefetch 10 progress messages at a time (they're lightweight)
      );

      this.isConsuming = true;
      this.logger.log(`✓ Successfully consuming from ${this.queueName} queue`);
    } catch (error) {
      this.logger.error(`Failed to start consuming from ${this.queueName}:`, error);
      throw error;
    }
  }

  /**
   * Handle a progress update from render-service
   */
  private async handleProgressUpdate(update: ProgressUpdate): Promise<void> {
    const { jobId, progress, stage, message, timestamp, metadata } = update;

    this.logger.debug(
      `[Progress] Job ${jobId}: ${stage} (${progress}%) - ${message}`
    );

    try {
      // Map render-service stage to job status
      const jobStatus = this.mapStageToJobStatus(stage);

      // Update job progress in database
      await this.jobsService.updateJobProgress(jobId, {
        progress,
        stage,
        message,
        metadata: {
          ...metadata,
          renderProgress: {
            stage,
            progress,
            message,
            timestamp,
            receivedAt: Date.now(),
          },
          step: metadata?.step || {
            stage,
            message,
            data: metadata?.stats,
          },
        },
      });

      // Handle terminal states
      if (stage === 'completed') {
        this.logger.log(`[Progress] Job ${jobId} completed via progress update`);
        // Note: Actual completion is handled by markJobCompleted in render.consumer
        // This is just for real-time progress tracking
      } else if (stage === 'failed') {
        this.logger.error(`[Progress] Job ${jobId} failed: ${metadata?.error?.message || message}`);
        // Note: Actual failure handling is done by markJobFailed in render.consumer
      } else if (stage === 'cancelled') {
        this.logger.warn(`[Progress] Job ${jobId} was cancelled`);
      }

      // TODO: Emit WebSocket/SSE event for real-time frontend updates
      // this.websocketGateway.emitJobProgress(jobId, update);

    } catch (error) {
      this.logger.error(`[Progress] Failed to handle progress update for job ${jobId}:`, error);
      // Don't throw - progress updates are best-effort
    }
  }

  /**
   * Map render-service stage to job status
   */
  private mapStageToJobStatus(stage: RenderStage): JobStatus {
    switch (stage) {
      case 'queued':
      case 'preparing':
      case 'downloading_assets':
      case 'generating_audio':
        return JobStatus.Rendering;
      case 'rendering_video':
      case 'compositing':
      case 'encoding':
        return JobStatus.Rendering;
      case 'uploading':
        return JobStatus.Uploading;
      case 'completed':
        return JobStatus.Completed;
      case 'failed':
        return JobStatus.Failed;
      case 'cancelled':
        return JobStatus.Cancelled;
      default:
        return JobStatus.Rendering;
    }
  }

  /**
   * Get consumer health status
   */
  getHealth(): { isConsuming: boolean; queueName: string } {
    return {
      isConsuming: this.isConsuming,
      queueName: this.queueName,
    };
  }
}
