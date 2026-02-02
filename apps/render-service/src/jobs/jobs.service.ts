import { Injectable, Logger, Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DATABASE_CONNECTION } from '../database/database.module';
import { videoJobs, listings, type VideoJob, type Listing } from '../database/schema';
import { JobStatus } from '../types';
import { StorageService } from '../storage/storage.service';
import * as fs from 'fs';

type Database = any; // Drizzle database type

export interface JobProgressUpdate {
  progress?: number;
  message?: string;
  stage?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly storage: StorageService,
  ) {}

  /**
   * Get job by ID (for render service)
   */
  async getJobById(jobId: string): Promise<VideoJob | null> {
    try {
      const [job] = await this.db
        .select()
        .from(videoJobs)
        .where(eq(videoJobs.id, jobId))
        .limit(1);

      return job || null;
    } catch (error) {
      this.logger.error(`Failed to fetch job ${jobId}:`, error);
      return null;
    }
  }

  /**
   * Get job with listing data
   */
  async getJobWithListing(jobId: string): Promise<{
    job: VideoJob;
    listing?: Listing;
  } | null> {
    const job = await this.getJobById(jobId);

    if (!job) {
      return null;
    }

    let listing: Listing | undefined;

    if (job.listingId) {
      try {
        const [listingResult] = await this.db
          .select()
          .from(listings)
          .where(eq(listings.id, job.listingId))
          .limit(1);

        listing = listingResult;
      } catch (error) {
        this.logger.warn(`Failed to fetch listing ${job.listingId} for job ${jobId}:`, error);
      }
    }

    return { job, listing };
  }

  /**
   * Update job status
   */
  async updateJobStatus(
    jobId: string,
    status: JobStatus,
    data?: {
      errorMessage?: string | null;
      signedUrl?: string | null;
      signedUrlExpiresAt?: Date | null;
      completedAt?: Date;
      metadata?: Record<string, unknown>;
    },
  ): Promise<VideoJob | null> {
    try {
      const [job] = await this.db
        .update(videoJobs)
        .set({
          status: status as any,
          errorMessage: data?.errorMessage ?? undefined,
          signedUrl: data?.signedUrl ?? undefined,
          signedUrlExpiresAt: data?.signedUrlExpiresAt ?? undefined,
          completedAt: data?.completedAt ?? undefined,
          metadata: data?.metadata ?? undefined,
          ...(status === JobStatus.Completed && { completedAt: new Date() }),
        } as any)
        .where(eq(videoJobs.id, jobId))
        .returning();

      return job || null;
    } catch (error) {
      this.logger.error(`Failed to update job ${jobId} status to ${status}:`, error);
      return null;
    }
  }

  /**
   * Update job progress
   */
  async updateJobProgress(jobId: string, progress: JobProgressUpdate): Promise<void> {
    const job = await this.getJobById(jobId);

    if (!job) {
      this.logger.warn(`Job ${jobId} not found for progress update`);
      return;
    }

    const existingMetadata = ((job as any).metadata ?? {}) as Record<string, any>;
    const existingSteps = Array.isArray(existingMetadata.steps) ? existingMetadata.steps : [];
    const step = (progress.metadata as any)?.step;
    const steps = step
      ? [
          ...existingSteps,
          {
            ts: Date.now(),
            ...step,
          },
        ]
      : existingSteps;
    const updatedMetadata = {
      ...existingMetadata,
      ...progress.metadata,
      steps,
      progress: progress.progress ?? existingMetadata.progress,
      message: progress.message ?? existingMetadata.message,
      stage: progress.stage ?? existingMetadata.stage,
      lastProgressAtMs: Date.now(),
    };

    try {
      await this.db
        .update(videoJobs)
        .set({
          metadata: updatedMetadata as any,
        } as any)
        .where(eq(videoJobs.id, jobId));

      this.logger.debug(`Job ${jobId} progress updated: ${progress.progress}%`);
    } catch (error) {
      this.logger.error(`Failed to update job ${jobId} progress:`, error);
    }
  }

  /**
   * Check if job is cancelled
   */
  async isJobCancelled(jobId: string): Promise<boolean> {
    const job = await this.getJobById(jobId);

    if (!job) {
      return false;
    }

    return job.status === JobStatus.Cancelled;
  }

  /**
   * Mark job as failed
   */
  async markJobFailed(jobId: string, errorMessage: string, metadata?: Record<string, unknown>): Promise<void> {
    const existingMetadata = metadata || {};
    const job = await this.getJobById(jobId);

    if (!job) {
      this.logger.warn(`Job ${jobId} not found for failure update`);
      return;
    }

    const updatedMetadata = {
      ...((job as any).metadata || {}),
      ...existingMetadata,
      stage: 'failed',
      message: 'Video generation failed',
      lastProgressAtMs: Date.now(),
    };

    await this.updateJobStatus(jobId, JobStatus.Failed, {
      errorMessage,
      metadata: updatedMetadata,
    });
  }

  /**
   * Mark job as completed with video upload to storage
   */
  async markJobCompleted(
    jobId: string,
    videoPath: string,
    metadata?: {
      duration?: number;
      width?: number;
      height?: number;
      format?: string;
      renderTimeMs?: number;
      workerId?: string;
      usage?: Record<string, unknown>;
      cost?: Record<string, unknown>;
      finalResult?: Record<string, unknown>;
    },
  ): Promise<void> {
    const job = await this.getJobById(jobId);

    if (!job) {
      this.logger.warn(`Job ${jobId} not found for completion update`);
      return;
    }

    const existingMetadata = ((job as any).metadata || {}) as Record<string, any>;
    const timings = (existingMetadata.timings || {}) as Record<string, number>;

    const completedAtMs = Date.now();
    timings.generationCompletedAtMs = completedAtMs;

    // Upload video to storage
    let videoKey: string;
    try {
      const videoBuffer = await fs.promises.readFile(videoPath);
      const filename = `video_${jobId}.mp4`;
      const uploadResult = await this.storage.uploadVideo(jobId, videoBuffer, filename);
      videoKey = uploadResult.key;

      // Cleanup local file after successful upload
      try {
        await fs.promises.unlink(videoPath);
        this.logger.log(`Cleaned up local video file: ${videoPath}`);
      } catch (e) {
        this.logger.warn(`Failed to cleanup local video file: ${videoPath}`, e);
      }
    } catch (error) {
      this.logger.error(`Failed to upload video for job ${jobId}:`, error);
      await this.markJobFailed(jobId, `Video upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return;
    }

    const updatedMetadata = {
      ...existingMetadata,
      progress: 100,
      message: 'Video generation complete',
      stage: 'complete',
      lastProgressAtMs: completedAtMs,
      timings,
      storage: {
        videoKey,
      },
      ...(metadata?.finalResult && { finalResult: metadata.finalResult }),
      ...(metadata?.duration && { videoDuration: metadata.duration }),
      ...(metadata?.width && { videoWidth: metadata.width }),
      ...(metadata?.height && { videoHeight: metadata.height }),
      ...(metadata?.format && { videoFormat: metadata.format }),
      ...(metadata?.renderTimeMs && { renderTimeMs: metadata.renderTimeMs }),
      ...(metadata?.workerId && { workerId: metadata.workerId }),
      ...(metadata?.usage && { usage: metadata.usage }),
      ...(metadata?.cost && { cost: metadata.cost }),
    };

    await this.updateJobStatus(jobId, JobStatus.Completed, {
      signedUrl: videoKey, // Store video key in signedUrl column for compatibility
      signedUrlExpiresAt: null,
      completedAt: new Date(completedAtMs),
      metadata: updatedMetadata,
    });
  }
}
