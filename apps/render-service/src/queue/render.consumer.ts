import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JobsService } from '../jobs/jobs.service';
import { RenderService } from '../render/render.service';
import { ProgressService } from '../progress/progress.service';
import { JobStatus } from '../types';
import * as amqplib from 'amqplib';

export interface QueueMessage {
  jobId: string;
  language?: string;
  style?: 'reels' | 'landscape' | 'square';
  duration?: number;
  storyStyle?: string;
  motionProfile?: 'classic' | 'modern';
  renderer?: 'ffmpeg' | 'remotion';
  voiceId?: string;
  musicId?: string;
  musicVolume?: number;
  audioUrl?: string;
  subtitlesUrl?: string;
  storyScript?: string;
  avatarConfig?: {
    enabled: boolean;
    provider?: 'heygen' | 'replicate' | 'higgsfield' | 'falai' | 'klingai';
    avatarId?: string;
    customAvatarImage?: string;
    /** Pre-generated avatar video URL (from backend pre-render phase) */
    videoUrl?: string;
    position: 'left' | 'right';
    scale: number;
    voiceId?: string;
  };
  priority?: 'high' | 'normal' | 'low';
  timeout?: number;
  maxRetries?: number;
}

@Injectable()
export class RenderServiceConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RenderServiceConsumer.name);
  private readonly rabbitmqUrl: string;
  private readonly queueName = 'render-jobs';
  private connection: any | null = null;
  private channel: any | null = null;
  private isConsuming = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly jobsService: JobsService,
    private readonly renderService: RenderService,
    private readonly progressService: ProgressService,
  ) {
    this.rabbitmqUrl = this.config.get<string>('RABBITMQ_URL', 'amqp://localhost:5672');
    this.logger.log('RenderServiceConsumer initialized');
  }

  async onModuleInit() {
    // Start consuming after a delay to ensure services are ready
    setTimeout(() => {
      this.connectAndStartConsuming();
    }, 5000);
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  private async connectAndStartConsuming() {
    if (this.isConsuming) {
      this.logger.warn('Already consuming, skipping...');
      return;
    }

    try {
      this.logger.log('Connecting to RabbitMQ...');
      this.connection = await amqplib.connect(this.rabbitmqUrl);
      this.channel = await this.connection.createChannel();

      // Setup error handlers
      this.connection.on('error', (err) => {
        this.logger.error('RabbitMQ connection error:', err);
      });

      this.connection.on('close', () => {
        this.logger.warn('RabbitMQ connection closed');
        this.isConsuming = false;
        this.scheduleReconnect();
      });

      // Assert queue
      await this.channel.assertQueue(this.queueName, { durable: true });
      await this.channel.prefetch(1);

      // Start consuming
      await this.channel.consume(this.queueName, async (msg) => {
        if (!msg) return;

        try {
          const content = JSON.parse(msg.content.toString());
          await this.processRenderJob(content);
          this.channel?.ack(msg);
        } catch (error) {
          this.logger.error('Error processing message:', error);
          this.channel?.nack(msg, false, false); // Don't requeue on error
        }
      });

      this.isConsuming = true;
      this.logger.log(`Started consuming from ${this.queueName} queue`);
    } catch (error) {
      this.logger.error('Failed to connect to RabbitMQ:', error);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;

    this.logger.warn('Scheduling RabbitMQ reconnect in 5s');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectAndStartConsuming();
    }, 5000);
  }

  private async disconnect() {
    try {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }

      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }

      if (this.connection) {
        await this.connection.close();
        this.connection = null;
      }

      this.isConsuming = false;
    } catch (error) {
      this.logger.error('Error disconnecting from RabbitMQ:', error);
    }
  }

  /**
   * Process render job from queue
   */
  private async processRenderJob(message: QueueMessage): Promise<void> {
    const { jobId, ...options } = message;
    this.logger.log(`Processing render job: ${jobId}`);

    // Create progress reporter for this job
    const progress = this.progressService.createReporter(jobId);

    try {
      // Report initial progress via RabbitMQ
      await progress.report({
        progress: 70,
        stage: 'queued',
        message: 'Render job received from queue',
      });

      await this.jobsService.updateJobProgress(jobId, {
        progress: 70,
        stage: 'render',
        message: 'Render job received',
        metadata: {
          step: {
            stage: 'render',
            message: 'Render job received',
            data: { renderer: options.renderer, style: options.style, duration: options.duration },
          },
        },
      });

      // Fetch job with listing from database
      const jobData = await this.jobsService.getJobWithListing(jobId);

      if (!jobData) {
        this.logger.error(`Job ${jobId} not found in database`);
        await progress.fail('Job not found in database', 'JOB_NOT_FOUND');
        await this.jobsService.updateJobProgress(jobId, {
          progress: 70,
          stage: 'render',
          message: 'Job not found in database',
          metadata: {
            step: {
              stage: 'render',
              message: 'Job not found in database',
            },
          },
        });
        await this.jobsService.markJobFailed(jobId, 'Job not found in database');
        return;
      }

      const { job, listing } = jobData;

      // Check if job was cancelled
      if (job.status === JobStatus.Cancelled) {
        this.logger.warn(`Job ${jobId} was cancelled, skipping`);
        await progress.report({
          progress: 70,
          stage: 'cancelled',
          message: 'Job cancelled before rendering',
        });
        await this.jobsService.updateJobProgress(jobId, {
          progress: 70,
          stage: 'render',
          message: 'Job cancelled before rendering',
          metadata: {
            step: {
              stage: 'render',
              message: 'Job cancelled before rendering',
            },
          },
        });
        return;
      }

      // Check if job already completed
      if (job.status === JobStatus.Completed) {
        this.logger.warn(`Job ${jobId} already completed, skipping`);
        await progress.report({
          progress: 100,
          stage: 'completed',
          message: 'Job already completed',
        });
        await this.jobsService.updateJobProgress(jobId, {
          progress: 70,
          stage: 'render',
          message: 'Job already completed',
          metadata: {
            step: {
              stage: 'render',
              message: 'Job already completed',
            },
          },
        });
        return;
      }

      // Build listing data from database or previewData
      const listingData = listing
        ? this.buildListingFromDb(listing)
        : this.buildListingFromPreview(job);

      // Report preparing progress
      await progress.report({
        progress: 72,
        stage: 'preparing',
        message: 'Preparing render resources...',
      });

      // Update status to Rendering
      await this.jobsService.updateJobStatus(jobId, JobStatus.Processing, {
        metadata: {
          progress: 75,
          message: 'Rendering video...',
          stage: 'render',
          lastProgressAtMs: Date.now(),
          steps: [
            ...(((job as any).metadata?.steps as any[]) || []),
            {
              ts: Date.now(),
              stage: 'render',
              message: 'Rendering started',
              data: {
                renderer: options.renderer || 'remotion',
                style: options.style || 'landscape',
                duration: options.duration || 45,
              },
            },
          ],
        },
      });

      // Report rendering started
      await progress.report({
        progress: 75,
        stage: 'rendering_video',
        message: 'Rendering video with Remotion...',
      });

      // Execute render
      const result = await this.renderService.executeRender({
        jobId,
        listing: listingData,
        options: {
          language: options.language || 'nl',
          style: options.style || 'landscape',
          duration: options.duration || 45,
          storyStyle: options.storyStyle,
          motionProfile: options.motionProfile,
          renderer: options.renderer || 'remotion',
          voiceId: options.voiceId,
          musicId: options.musicId,
          musicVolume: options.musicVolume,
          avatarConfig: options.avatarConfig,
          audioUrl: options.audioUrl || job.audioUrl || undefined,
          subtitlesUrl: options.subtitlesUrl || job.subtitlesUrl || undefined,
        },
      });

      // Report encoding progress
      await progress.report({
        progress: 85,
        stage: 'encoding',
        message: 'Encoding final video...',
        metadata: {
          stats: {
            renderTimeMs: result.renderTimeMs,
          },
        },
      });

      await this.jobsService.updateJobProgress(jobId, {
        progress: 90,
        stage: 'render',
        message: 'Render completed, uploading video...',
        metadata: {
          step: {
            stage: 'render',
            message: 'Render completed, uploading video',
            data: {
              duration: result.duration,
              width: result.metadata?.width,
              height: result.metadata?.height,
              renderTimeMs: result.renderTimeMs,
            },
          },
        },
      });

      // Report uploading progress
      await progress.report({
        progress: 95,
        stage: 'uploading',
        message: 'Uploading video to storage...',
      });

      // Mark job as completed (uploads to storage internally)
      await this.jobsService.markJobCompleted(jobId, result.videoPath, {
        duration: result.duration,
        renderTimeMs: result.renderTimeMs,
        width: result.metadata?.width,
        height: result.metadata?.height,
        format: result.metadata?.format || 'mp4',
        finalResult: {
          renderService: true,
          videoPath: result.videoPath,
          duration: result.duration,
          width: result.metadata?.width,
          height: result.metadata?.height,
          renderTimeMs: result.renderTimeMs,
          renderer: options.renderer || 'remotion',
          avatarConfig: options.avatarConfig,
        },
      });

      // Report completion via progress service
      await progress.complete({
        duration: result.duration,
        width: result.metadata?.width,
        height: result.metadata?.height,
        renderTimeMs: result.renderTimeMs,
        renderer: options.renderer || 'remotion',
      });

      this.logger.log(`Job ${jobId} completed successfully in ${result.renderTimeMs}ms`);
    } catch (error) {
      this.logger.error(`Failed to process job ${jobId}:`, error);

      // Report failure via progress service
      await progress.fail(
        error instanceof Error ? error : 'Video generation failed',
        'RENDER_ERROR'
      );

      await this.jobsService.markJobFailed(
        jobId,
        error instanceof Error ? error.message : 'Video generation failed',
      );
    }
  }

  /**
   * Build listing data from database listing
   */
  private buildListingFromDb(listing: any): Record<string, unknown> {
    return {
      externalId: listing.externalId,
      source: listing.source,
      sourceUrl: listing.sourceUrl,
      title: listing.title,
      description: listing.description,
      price: listing.price ? Number(listing.price) : undefined,
      priceType: listing.priceType,
      propertyType: listing.propertyType,
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      livingArea: listing.livingArea ? Number(listing.livingArea) : undefined,
      landArea: listing.landArea ? Number(listing.landArea) : undefined,
      yearBuilt: listing.yearBuilt,
      energyRating: listing.energyRating,
      address: listing.address,
      city: listing.city,
      postalCode: listing.postalCode,
      province: listing.province,
      country: listing.country || 'Belgium',
      latitude: listing.latitude ? Number(listing.latitude) : undefined,
      longitude: listing.longitude ? Number(listing.longitude) : undefined,
      images: Array.isArray(listing.images) ? listing.images : [],
      features: listing.features || [],
      rawData: listing.rawData || {},
    };
  }

  /**
   * Build listing data from job previewData
   */
  private buildListingFromPreview(job: any): Record<string, unknown> {
    const previewData = (job as any).previewData || {};
    return {
      externalId: previewData.externalId,
      source: previewData.source,
      sourceUrl: job.sourceUrl,
      title: previewData.title,
      description: previewData.description,
      price: previewData.price,
      priceType: previewData.priceType,
      propertyType: previewData.propertyType,
      bedrooms: previewData.bedrooms,
      bathrooms: previewData.bathrooms,
      livingArea: previewData.livingArea,
      landArea: previewData.landArea,
      yearBuilt: previewData.yearBuilt,
      energyRating: previewData.energyRating,
      address: previewData.address,
      city: previewData.city,
      postalCode: previewData.postalCode,
      province: previewData.province,
      country: previewData.country || 'Belgium',
      latitude: previewData.latitude,
      longitude: previewData.longitude,
      images: Array.isArray(previewData.images) ? previewData.images : [],
      features: previewData.features || [],
      rawData: previewData.rawData || {},
    };
  }
}
