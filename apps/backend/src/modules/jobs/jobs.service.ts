import {
  Injectable,
  BadRequestException,
  NotFoundException,
  HttpException,
  HttpStatus,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { CacheService } from '../../common/cache/cache.service';
import { QueueService } from '../queue/queue.service';
import { ScraperService } from '../scraper/scraper.service';
import { VideoGeneratorService } from '../video-generator/video-generator.service';
import { AvatarOrchestratorService } from '../video-generator/avatar-orchestrator.service';
import { StorageService } from '../storage/storage.service';
import { StorageSignedUrlService } from '../storage/storage-signed-url.service';
import type { AudioSubtitlesResult } from '../video-generator/video-generator.service';
import * as fs from 'fs';
import { DATABASE_CONNECTION } from '../../database/database.module';
import type { Database } from '../../database/database.module';
import { Inject } from '@nestjs/common';
import { videoJobs, listings, type Listing, type VideoJob, type NewListing } from '@dakdak/database';
import { and, desc, eq, gte, gt, lt, inArray, isNotNull, sql } from 'drizzle-orm';
import { JobStatus, ListingSource, VideoLanguage, VideoStyle, AvatarProvider } from '@dakdak/shared';
import { CreateJobDto, PreviewJobDto, ApproveJobDto, CreateFromListingDto } from './dto';
import type { ScrapedListing } from '../scraper/dto/scraped-listing.dto';
import {
  retryWithBackoff,
  CircuitBreaker,
  jobMetricsCollector,
  createJobLogger,
  healthMonitor,
  healthCheckScheduler,
  type JobTiming,
} from './utils';

type JobTimings = {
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
};

@Injectable()
export class JobsService implements OnModuleInit {
  private readonly logger = new Logger(JobsService.name);
  private readonly jobLogger = createJobLogger('JobsService');
  private readonly videoGenerationCircuitBreaker = new CircuitBreaker(5, 60000, 3);

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly config: ConfigService,
    private readonly cache: CacheService,
    private readonly queue: QueueService,
    private readonly scraper: ScraperService,
    private readonly videoGenerator: VideoGeneratorService,
    private readonly avatarOrchestrator: AvatarOrchestratorService,
    private readonly storage: StorageService,
    private readonly storageSignedUrl: StorageSignedUrlService,
  ) { }

  async onModuleInit(): Promise<void> {
    // Start health monitoring if enabled
    const healthMonitoringEnabled = this.config.get<boolean>('HEALTH_MONITORING_ENABLED', true);
    if (healthMonitoringEnabled) {
      this.jobLogger.info('Starting health monitoring...');
      healthCheckScheduler.start();
    }
  }

  /**
   * Preview a listing URL - scrape and return data for approval
   */
  async previewJob(userId: string, dto: PreviewJobDto): Promise<{
    jobId: string;
    listing: ScrapedListing;
    estimatedDuration: number;
  }> {
    const source = this.getSourceFromUrl(dto.url);
    await this.enforceDailyLimit(userId);

    // Cache Check: Listings
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [cachedListing] = await this.db
      .select()
      .from(listings)
      .where(and(eq(listings.sourceUrl, dto.url), gt(listings.lastScrapedAt, twentyFourHoursAgo)))
      .limit(1);

    let previewData: ScrapedListing | null = null;
    let cachedListingId: string | null = null;

    if (cachedListing) {
      previewData = this.buildPreviewFromListing(cachedListing);

      cachedListingId = cachedListing.id;
      if ((previewData.images ?? []).length === 0) {
        this.logger.warn(
          `Cached listing has no images; re-scraping ${dto.url} instead of using cache.`,
        );
        previewData = null;
        cachedListingId = null;
      } else {
        this.logger.log(`Using cached listing data for ${dto.url}`);
      }
    } else {
      // Cache Check: Recent Jobs
      const [cachedJob] = await this.db
        .select()
        .from(videoJobs)
        .where(
          and(
            eq(videoJobs.sourceUrl, dto.url),
            isNotNull(videoJobs.previewData),
            gt(videoJobs.createdAt, twentyFourHoursAgo)
          )
        )
        .orderBy(desc(videoJobs.createdAt))
        .limit(1);

      if (cachedJob && cachedJob.previewData) {
        previewData = cachedJob.previewData as unknown as ScrapedListing;
        this.logger.log(`Using cached job data from job ${cachedJob.id} for ${dto.url}`);
      }
    }

    // Create a pending job
    const correlationId = randomUUID();
    const now = new Date();
    const scrapeStartedAtMs = Date.now();
    const { assetRetentionUntil, scrapeDataRetentionUntil } = this.getRetentionDates(now);

    // If we have cached data, status is AwaitingApproval, otherwise Scraping
    const initialStatus = previewData ? JobStatus.AwaitingApproval : JobStatus.Scraping;

    const [job] = await this.db
      .insert(videoJobs)
      .values({
        id: randomUUID(),
        sourceUrl: dto.url,
        source,
        requestedBy: userId,
        attested: true, // Auto-attested for autonomous flow
        language: VideoLanguage.Nl,
        style: VideoStyle.Modern,
        duration: 45,
        status: initialStatus,
        attemptCount: 0,
        correlationId,
        assetRetentionUntil,
        scrapeDataRetentionUntil,
        previewData: previewData as any,
        listingId: cachedListingId,
        metadata: {
          timings: {
            scrapeStartedAtMs,
            scrapeCompletedAtMs: previewData ? Date.now() : undefined,
          },
        },
      } as any)
      .returning();

    if (previewData) {
      try {
        // Auto-save listing if needed
        if (!cachedListingId) {
          const savedListing = await this.saveListingFromPreview(previewData);
          cachedListingId = savedListing.id;
          await this.db.update(videoJobs).set({ listingId: cachedListingId } as any).where(eq(videoJobs.id, job.id));
        }

        // REMOVED: Start generation immediately - wait for approval instead
        // this.generateVideoAsync(job.id, previewData, {
        //   language: 'nl',
        //   style: 'reels',
        //   duration: 45,
        // });

        const estimatedDuration = this.videoGenerator.estimateGenerationTime({
          language: 'nl',
          style: 'landscape',
          duration: 45,
        });

        return {
          jobId: job.id,
          listing: previewData,
          estimatedDuration,
        };
      } catch (e: any) {
        this.logger.error('Preview error (cached path):', e);
        throw new HttpException(`Preview error: ${e.message}`, HttpStatus.INTERNAL_SERVER_ERROR);
      }
    }

    try {
      // Scrape the listing
      this.logger.log(`Scraping preview for job ${job.id}: ${dto.url}`);
      const listing = await this.scraper.scrape(dto.url);

      // Update job with preview data and set to Generating Story
      const scrapeCompletedAtMs = Date.now();

      // Save listing to database immediately
      const savedListing = await this.saveListingFromPreview(listing);

      await this.db
        .update(videoJobs)
        .set({
          status: JobStatus.AwaitingApproval,
          previewData: listing as any,
          listingId: savedListing.id,
          metadata: {
            timings: {
              scrapeStartedAtMs,
              scrapeCompletedAtMs,
              generationStartedAtMs: Date.now(),
            },
          },
        } as any)
        .where(eq(videoJobs.id, job.id));

      // REMOVED: Start async video generation - wait for approval instead
      // this.generateVideoAsync(job.id, listing, {
      //   language: 'nl',
      //   style: 'reels',
      //   duration: 45,
      // });

      const estimatedDuration = this.videoGenerator.estimateGenerationTime({
        language: 'nl',
        style: 'landscape',
        duration: 45,
      });

      return {
        jobId: job.id,
        listing,
        estimatedDuration,
      };
    } catch (error: any) {
      // Update job as failed
      await this.updateStatus(job.id, JobStatus.Failed, {
        errorMessage: error instanceof Error ? error.message : 'Scraping failed',
      });
      throw new HttpException(`Scraping error: ${error.message}`, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Approve a previewed job and start video generation
   */
  async approveJob(userId: string, jobId: string, dto: ApproveJobDto): Promise<VideoJob> {
    const job = await this.getJob(userId, jobId);

    if (job.status !== JobStatus.AwaitingApproval) {
      throw new BadRequestException(`Job is not awaiting approval. Current status: ${job.status}`);
    }

    // Use listing data from:
    // 1. Database listing (if listingId exists) - preferred as it's the stored/cached data
    // 2. Job's previewData (fallback for jobs without listingId)
    let listingData: ScrapedListing;

    if (job.listingId) {
      // Fetch listing data from database (reuse existing data, no re-scraping)
      const [listing] = await this.db
        .select()
        .from(listings)
        .where(eq(listings.id, job.listingId))
        .limit(1);

      if (!listing) {
        throw new BadRequestException('Listing not found. Please create a new preview.');
      }

      this.logger.log(`Using existing listing data from database for job ${jobId} (listing ${job.listingId})`);
      listingData = this.buildPreviewFromListing(listing);
    } else if (!job.previewData) {
      throw new BadRequestException('Job has no preview data. Please create a new preview.');
    } else {
      // Fallback to previewData from job
      listingData = job.previewData as unknown as ScrapedListing;
      this.logger.log(`Using preview data from job ${jobId}`);
    }

    // Update job with approved settings
    const language = dto.language || (job.language as 'nl' | 'fr' | 'en');
    const visualStyle = (dto.style || job.style) as VideoStyle;
    const duration = this.clampDuration(dto.duration || job.duration);
    // Use render service if enabled, otherwise fallback to local FFmpeg
    const renderServiceEnabled = this.config.get<boolean>('RENDER_SERVICE_ENABLED', false);
    const renderEngine = dto.renderEngine || (renderServiceEnabled ? 'remotion' : 'ffmpeg');
    const renderStyle: 'landscape' | 'square' | 'reels' = 'landscape';

    // Derived styles
    const storyStyle =
      visualStyle === VideoStyle.Luxury
        ? 'luxury'
        : visualStyle === VideoStyle.Dynamic
          ? 'energetic'
          : 'professional';
    const motionProfile =
      visualStyle === VideoStyle.Dynamic || visualStyle === VideoStyle.Modern
        ? 'modern'
        : 'classic';

    // =================================================================================
    // Settings Unification (Legacy -> Nested)
    // =================================================================================
    // This section transforms the legacy flat DTO format (sent by frontend) into the
    // newer nested structure expected by the video generation pipeline.
    //
    // Legacy Frontend Payload (7 fields):
    //   { language, style, duration, renderEngine, voiceId, musicId, musicVolume, avatar }
    //
    // New Backend Structure (11 nested DTOs):
    //   { videoSettings, audioSettings, effectsSettings, introSettings, outroSettings,
    //     brandSettings, avatarConfig, ... }
    //
    // The transformation below ensures backward compatibility while supporting the full
    // feature set when the frontend is updated.
    // =================================================================================

    // 1. Audio Settings
    // Priority: dto.audioSettings > dto.musicId/Volume (legacy) > sensible defaults
    const audioSettings = dto.audioSettings || {
      musicId: dto.musicId?.trim() || undefined,
      musicVolume: typeof dto.musicVolume === 'number' ? Math.min(1, Math.max(0, dto.musicVolume)) : 0.3,
      voiceVolume: 1.0,
      fadeInSeconds: 0.5,
      fadeOutSeconds: 0.5,
    };

    // 2. Avatar Configuration
    // Priority: dto.avatarConfig (new) > dto.avatar (legacy) > undefined
    // Legacy 'avatar' format: { enabled, avatarId, customAvatarImage, position, scale }
    // New 'avatarConfig' format: adds provider, backgroundType, backgroundPath, voiceId
    let avatarConfig: any = undefined;
    if (dto.avatarConfig) {
      avatarConfig = {
        enabled: dto.avatarConfig.enabled !== false, // Default to true if object exists
        provider: dto.avatarConfig.provider || 'higgsfield',
        avatarId: dto.avatarConfig.avatarId,
        customAvatarImage: dto.avatarConfig.customAvatarImage,
        position: dto.avatarConfig.position || 'right',
        scale: dto.avatarConfig.scale || 0.7,
        backgroundType: dto.avatarConfig.backgroundType || 'transparent',
        backgroundPath: dto.avatarConfig.backgroundPath,
        voiceId: dto.avatarConfig.voiceId,
      };
    } else if (dto.avatar?.enabled) {
      // Legacy mapping: transform old 'avatar' format to new 'avatarConfig'
      const legacyAvatar = dto.avatar as {
        provider?: string;
        avatarId?: string;
        customAvatarImage?: string;
        position?: 'left' | 'right';
        scale?: number;
      };
      avatarConfig = {
        enabled: true,
        provider: legacyAvatar.provider || 'higgsfield', // Default for legacy
        avatarId: legacyAvatar.avatarId,
        customAvatarImage: legacyAvatar.customAvatarImage,
        position: legacyAvatar.position || 'right',
        scale: legacyAvatar.scale || 0.7,
        backgroundType: 'transparent',
      };
      this.logger.debug(`Mapped legacy avatar config to avatarConfig: provider=${avatarConfig.provider}`);
    }

    // 3. Video Settings (Resolution, Orientation, FPS)
    // Priority: dto.videoSettings > sensible defaults for real estate videos
    const videoSettings = dto.videoSettings || {
      orientation: 'landscape',
      resolution: '1080p',
      fps: 30,
    };

    // 4. Effects Settings
    // Priority: dto.effectsSettings > sensible defaults (no effects by default)
    const effectsSettings = dto.effectsSettings || {
      defaultEffect: 'none',
      effectsMode: 'render',
      perImageEffects: [],
    };

    // 5. Intro/Outro Settings
    // Priority: dto.introSettings/outroSettings > disabled by default
    const introSettings = dto.introSettings || { enabled: false };
    const outroSettings = dto.outroSettings || { enabled: false };

    // 6. Brand Settings
    // Priority: dto.brandSettings > disabled by default
    const brandSettings = dto.brandSettings || {
      logoEnabled: false,
      watermarkEnabled: false,
    };

    const generationStartedAtMs = Date.now();
    const existingMetadata = ((job as any).metadata ?? {}) as Record<string, any>;
    const existingTimings = (existingMetadata.timings ?? {}) as Record<string, number>;

    // Prepare metadata with unified settings
    // All nested settings are now populated with sensible defaults above
    const newMetadata = {
      ...existingMetadata,
      renderEngine,

      // Store unified settings objects (with defaults applied)
      videoSettings,
      audioSettings,
      effectsSettings,
      introSettings,
      outroSettings,
      brandSettings,
      avatarConfig, // Store the unified avatar config (null if disabled)

      // Keep legacy top-level fields for backward compatibility
      // This allows older consumers to still access these fields
      musicId: audioSettings.musicId,
      musicVolume: audioSettings.musicVolume,
      voiceId: dto.voiceId || avatarConfig?.voiceId,

      timings: {
        ...existingTimings,
        generationStartedAtMs,
      },
    };

    await this.db
      .update(videoJobs)
      .set({
        language: language as any,
        style: visualStyle,
        duration,
        attested: true,
        status: JobStatus.GeneratingStory,
        metadata: newMetadata,
      } as any)
      .where(eq(videoJobs.id, jobId));

    // Save listing to database if not already saved
    if (!job.listingId) {
      const savedListing = await this.saveListingFromPreview(listingData);
      await this.db
        .update(videoJobs)
        .set({
          listingId: savedListing.id,
        } as any)
        .where(eq(videoJobs.id, jobId));
      this.logger.log(`Saved listing ${savedListing.id} to database for job ${jobId}`);
    }

    // Check if pre-render avatar is enabled (renderServiceEnabled already determined above)
    const preRenderAvatarEnabled = this.config.get<boolean>('PRE_RENDER_AVATAR_ENABLED', true);

    // Pre-render avatar generation (when using render-service)
    // This generates the avatar video before sending to render-service
    // So render-service only needs to composite the final video
    if (
      renderServiceEnabled &&
      preRenderAvatarEnabled &&
      avatarConfig?.enabled &&
      avatarConfig?.provider
    ) {
      try {
        this.logger.log(`[PRE-RENDER] Starting avatar video generation for job ${jobId} with provider ${avatarConfig.provider}`);

        await this.updateStatus(jobId, JobStatus.GeneratingVoice, {
          metadata: {
            ...newMetadata,
            progress: 30,
            message: 'Generating avatar video...',
            stage: 'avatar',
          },
        });

        // Generate a simple script preview for avatar (full script will be generated by render-service)
        const scriptPreview = listingData.title
          ? `Welcome to ${listingData.title}. ${listingData.description?.slice(0, 200) || ''}`
          : 'Welcome to this beautiful property.';

        const avatarResult = await this.avatarOrchestrator.generate({
          script: scriptPreview,
          language: language as any,
          avatarConfig: {
            enabled: true,
            provider: avatarConfig.provider as AvatarProvider,
            avatarId: avatarConfig.avatarId,
            customAvatarImage: avatarConfig.customAvatarImage,
            position: avatarConfig.position || 'right',
            scale: avatarConfig.scale || 0.7,
            backgroundType: avatarConfig.backgroundType || 'transparent',
            backgroundPath: avatarConfig.backgroundPath,
            voiceId: avatarConfig.voiceId,
          },
          duration,
          onProgress: (message) => {
            this.logger.log(`[PRE-RENDER] ${jobId}: ${message}`);
          },
        });

        // Add the generated video URL to avatarConfig
        if (avatarResult.videoUrl) {
          avatarConfig.videoUrl = avatarResult.videoUrl;
          this.logger.log(`[PRE-RENDER] Avatar video URL generated for job ${jobId}: ${avatarResult.videoUrl.substring(0, 80)}...`);
        } else if (avatarResult.videoPath) {
          // If only videoPath is available, upload to storage
          const videoBuffer = await fs.promises.readFile(avatarResult.videoPath);
          const storageKey = `avatars/${jobId}_${Date.now()}.mp4`;
          const uploadResult = await this.storage.uploadFile(
            storageKey,
            videoBuffer,
            'video/mp4',
          );
          // Get presigned URL for access (24 hour expiry for render-service)
          const presigned = await this.storage.getPresignedUrl(uploadResult.key, 86400);
          avatarConfig.videoUrl = presigned.url;
          this.logger.log(`[PRE-RENDER] Avatar video uploaded for job ${jobId}: ${uploadResult.key}`);
        }
      } catch (avatarError: any) {
        this.logger.warn(`[PRE-RENDER] Avatar generation failed for job ${jobId}: ${avatarError?.message}`);
        // Continue without avatar - render-service will proceed without it
      }
    }

    // Prepare payload with unified settings (all have defaults applied above)
    const jobPayload = {
      language,
      style: renderStyle,
      duration,
      storyStyle,
      motionProfile,
      renderer: renderEngine,
      voiceId: dto.voiceId || avatarConfig?.voiceId,

      // Pass the full unified objects (with sensible defaults applied)
      videoSettings,
      audioSettings,
      effectsSettings,
      introSettings,
      outroSettings,
      brandSettings,
      avatarConfig, // Includes videoUrl if pre-rendered, null if disabled

      // Legacy fallbacks for consumers not yet updated to new structure
      musicId: audioSettings.musicId,
      musicVolume: audioSettings.musicVolume,
    };

    if (renderServiceEnabled) {
      // Generate audio + subtitles before sending to render-service (Remotion needs these)
      let audioResult: AudioSubtitlesResult | undefined;
      try {
        this.logger.log(`Generating story + audio/subtitles for render-service job ${jobId}`);

        const story = await this.videoGenerator.generateStoryOnly(listingData, {
          language,
          style: renderStyle,
          duration,
          storyStyle,
          motionProfile,
          voiceId: dto.voiceId || avatarConfig?.voiceId,
          musicId: audioSettings.musicId,
          musicVolume: audioSettings.musicVolume,
          avatarConfig,
        });

        audioResult = await this.videoGenerator.generateAudioAndSubtitles(
          listingData,
          story.script,
          {
            language,
            style: renderStyle,
            duration,
            storyStyle,
            motionProfile,
            voiceId: dto.voiceId || avatarConfig?.voiceId,
            musicId: audioSettings.musicId,
            musicVolume: audioSettings.musicVolume,
            avatarConfig,
          },
          (progress) => {
            const nowMs = Date.now();
            const statusMap: Record<string, string> = {
              story: JobStatus.GeneratingStory,
              tts: JobStatus.GeneratingVoice,
              subtitles: JobStatus.GeneratingSubtitles,
            };

            const newStatus = statusMap[progress.stage];
            void this.db
              .update(videoJobs)
              .set({
                status: newStatus || JobStatus.GeneratingSubtitles,
                metadata: {
                  ...newMetadata,
                  progress: progress.progress,
                  message: progress.message,
                  stage: progress.stage,
                  lastProgressAtMs: nowMs,
                  timings: {
                    ...(newMetadata.timings || {}),
                    generationStartedAtMs,
                  },
                },
              } as any)
              .where(eq(videoJobs.id, jobId));
          },
        );

        // Upload audio + subtitles to storage for render-service
        const audioBuffer = await fs.promises.readFile(audioResult.audioPath);
        const subtitlesBuffer = await fs.promises.readFile(audioResult.subtitlesPath);

        const audioKey = `audio/${jobId}/narration_${Date.now()}.mp3`;
        const subtitlesKey = `subtitles/${jobId}/subtitles_${Date.now()}.srt`;

        const audioUpload = await this.storage.uploadFile(audioKey, audioBuffer, 'audio/mpeg');
        const subtitlesUpload = await this.storage.uploadFile(subtitlesKey, subtitlesBuffer, 'application/x-subrip');

        const audioSigned = await this.storage.getPresignedUrl(audioUpload.key, 86400);
        const subtitlesSigned = await this.storage.getPresignedUrl(subtitlesUpload.key, 86400);

        await this.db
          .update(videoJobs)
          .set({
            storyScript: story.script,
            audioUrl: audioSigned.url,
            subtitlesUrl: subtitlesSigned.url,
            metadata: {
              ...newMetadata,
              progress: 68,
              message: 'Audio and subtitles ready',
              stage: 'subtitles',
              lastProgressAtMs: Date.now(),
              timings: {
                ...(newMetadata.timings || {}),
                generationStartedAtMs,
              },
              usage: {
                ...(newMetadata as any).usage,
                tts: audioResult.usage?.tts,
              },
              cost: audioResult.cost,
            },
          } as any)
          .where(eq(videoJobs.id, jobId));

        // Cleanup temp files
        try {
          if (fs.existsSync(audioResult.audioPath)) await fs.promises.unlink(audioResult.audioPath);
          if (fs.existsSync(audioResult.subtitlesPath)) await fs.promises.unlink(audioResult.subtitlesPath);
        } catch (cleanupError) {
          this.logger.warn(`Failed to cleanup audio/subtitles temp files for job ${jobId}`, cleanupError as any);
        }

        // Attach signed URLs to render payload
        (jobPayload as any).audioUrl = audioSigned.url;
        (jobPayload as any).subtitlesUrl = subtitlesSigned.url;
        (jobPayload as any).storyScript = story.script;
      } catch (audioError: any) {
        this.logger.warn(`Audio/subtitles generation failed for job ${jobId}: ${audioError?.message}`);
      }

      // Publish to isolated render service (handles Remotion rendering)
      this.logger.log(`Publishing job ${jobId} to isolated render service (avatarVideoUrl: ${avatarConfig?.videoUrl ? 'yes' : 'no'})`);
      const renderQueued = await this.queue.publishRenderJob(jobId, jobPayload);

      if (!renderQueued) {
        // Render service unavailable - fallback to local FFmpeg via legacy queue
        this.logger.warn(`Render service unavailable for job ${jobId}, falling back to local FFmpeg via legacy queue`);
        const queued = await this.queue.publishVideo(jobId, jobPayload);

        if (!queued) {
          // Fallback to sync processing if queue is down
          this.logger.warn(`Failed to publish to queue for job ${jobId}, falling back to sync processing`);
          this.processVideoGeneration(jobId, listingData, jobPayload as any);
        }
      }
    } else {
      // Local FFmpeg path - publish to video-generate queue
      const queued = await this.queue.publishVideo(jobId, jobPayload);

      if (!queued) {
        // Fallback to sync processing if queue is down
        this.logger.warn(`Failed to publish to queue for job ${jobId}, falling back to sync processing`);
        this.processVideoGeneration(jobId, listingData, jobPayload as any);
      }
    }

    return this.findById(jobId) as Promise<VideoJob>;
  }

  /**
   * Cancel a pending or awaiting approval job
   */
  async cancelJob(userId: string, jobId: string): Promise<VideoJob> {
    const job = await this.getJob(userId, jobId);

    const allowedStatuses = [
      JobStatus.Pending,
      JobStatus.AwaitingApproval,
      JobStatus.Scraping,
      JobStatus.GeneratingStory,
      JobStatus.GeneratingVoice,
      JobStatus.GeneratingSubtitles,
      JobStatus.Rendering,
    ];

    if (!allowedStatuses.includes(job.status as any)) {
      throw new BadRequestException(`Cannot cancel job with status: ${job.status}`);
    }

    return this.updateStatus(jobId, JobStatus.Cancelled);
  }

  /**
   * Delete a job and its associated files
   */
  async deleteJob(userId: string, jobId: string): Promise<void> {
    const job = await this.getJob(userId, jobId);

    // Delete associated files from storage
    try {
      await this.storage.deleteJobFiles(jobId);
    } catch (e) {
      this.logger.warn(`Failed to cleanup files for job ${jobId}`, e);
      // Continue with DB deletion even if storage cleanup fails
    }

    await this.db.delete(videoJobs).where(eq(videoJobs.id, jobId));
    this.logger.log(`Job ${jobId} deleted by user ${userId}`);
  }

  /**
   * Get all jobs for a user
   */
  async getJobs(userId: string) {
    const jobs = await this.db
      .select()
      .from(videoJobs)
      .where(eq(videoJobs.requestedBy, userId))
      .orderBy(desc(videoJobs.createdAt));
    const updated: VideoJob[] = [];
    for (const job of jobs) {
      updated.push(await this.markStuckIfNeeded(job));
    }
    return updated;
  }


  /**
   * Generate video asynchronously
   */
  /**
   * Process video generation (called by RabbitMQ consumer)
   */
  async processVideoGeneration(
    jobId: string,
    listing: ScrapedListing,
    options: {
      language: 'nl' | 'fr' | 'en';
      style: 'reels' | 'landscape' | 'square';
      duration: number;
      storyStyle?: 'professional' | 'casual' | 'luxury' | 'energetic';
      motionProfile?: 'classic' | 'modern';
      renderer?: 'ffmpeg'; // Note: 'remotion' renderer removed - use render-service for Remotion rendering
      voiceId?: string;
      musicId?: string;
      musicVolume?: number;
      avatarConfig?: {
        enabled: boolean;
        avatarId?: string;
        customAvatarImage?: string;
        position: 'left' | 'right';
        scale: number;
      };
    }
  ): Promise<void> {
    const existingJob = await this.findById(jobId);
    const existingMetadata = ((existingJob?.metadata ?? {}) as Record<string, any>) || {};
    const timings: JobTimings = {
      ...(existingMetadata.timings as JobTimings | undefined),
      generationStartedAtMs: Date.now(),
    };
    let metadata: Record<string, any> = {
      ...existingMetadata,
      timings,
    };
    let lastStage: string | null = null;
    const attemptCount = existingJob?.attemptCount || 0;

    try {
      // Use circuit breaker for video generation to prevent cascading failures
      const result = await this.videoGenerationCircuitBreaker.execute(async () => {
        // Use retry logic for transient failures
        return await retryWithBackoff(async () => {
          this.jobLogger.info(`Generating video for job ${jobId} (attempt ${attemptCount + 1})`);

          return await this.videoGenerator.generateVideo(listing, options, async (progress) => {
            // Update job status based on progress stage
            const statusMap: Record<string, string> = {
              story: JobStatus.GeneratingStory,
              tts: JobStatus.GeneratingVoice,
              avatar: JobStatus.GeneratingVoice, // Use same status as TTS for avatar
              subtitles: JobStatus.GeneratingSubtitles,
              render: JobStatus.Rendering,
              complete: JobStatus.Completed,
            };

            const nowMs = Date.now();
            metadata = {
              ...metadata,
              progress: progress.progress,
              message: progress.message,
              stage: progress.stage,
              lastProgressAtMs: nowMs,
              timings,
            };

            if (lastStage !== progress.stage) {
              lastStage = progress.stage;
              this.logger.log(`Job ${jobId} stage -> ${progress.stage} (${progress.progress}%)`);
            }

            if (progress.stage === 'story') {
              timings.storyStartedAtMs ??= nowMs;
            }
            if (progress.stage === 'tts') {
              timings.storyCompletedAtMs ??= nowMs;
              timings.ttsStartedAtMs ??= nowMs;
            }
            if (progress.stage === 'subtitles') {
              timings.ttsCompletedAtMs ??= nowMs;
              timings.subtitlesStartedAtMs ??= nowMs;
            }
            if (progress.stage === 'render') {
              timings.subtitlesCompletedAtMs ??= nowMs;
              timings.renderStartedAtMs ??= nowMs;
            }

            // Check for cancellation
            // We do this by checking the fresh status from DB
            const currentJob = await this.db.query.videoJobs.findFirst({
              where: eq(videoJobs.id, jobId),
              columns: { status: true }
            });

            if (currentJob?.status === JobStatus.Cancelled) {
              throw new Error('Job was cancelled by user');
            }

            const newStatus = statusMap[progress.stage];
            if (newStatus && newStatus !== JobStatus.Completed) {
              await this.db
                .update(videoJobs)
                .set({
                  status: newStatus,
                  metadata,
                } as any)
                .where(eq(videoJobs.id, jobId));
            }
          });
        });
      });

      this.logger.log(`Video generation complete: ${result.videoPath}`);
      if (result.usage) {
        this.logger.log(`Job ${jobId} usage summary: ${JSON.stringify(result.usage)}`);
      }
      if (result.cost) {
        this.logger.log(`Job ${jobId} cost estimate: ${JSON.stringify(result.cost)}`);
      }

      // Upload video to storage
      await this.updateStatus(jobId, JobStatus.Rendering, {
        metadata: {
          ...metadata,
          progress: 95,
          message: 'Uploading video...',
          stage: 'uploading',
          lastProgressAtMs: Date.now(),
          timings,
        },
      });

      const videoBuffer = await fs.promises.readFile(result.videoPath);
      const uploadResult = await this.storage.uploadVideo(jobId, videoBuffer, `video_${jobId}.mp4`);

      // Cleanup local files
      try {
        await fs.promises.unlink(result.videoPath);
        if (fs.existsSync(result.audioPath)) await fs.promises.unlink(result.audioPath);
        if (fs.existsSync(result.subtitlesPath)) await fs.promises.unlink(result.subtitlesPath);
      } catch (e) {
        this.logger.warn(`Failed to cleanup files for job ${jobId}`, e);
      }

      // Update job with completed data
      const completedAtMs = Date.now();
      timings.renderCompletedAtMs ??= completedAtMs;
      timings.generationCompletedAtMs ??= completedAtMs;

      await this.db
        .update(videoJobs)
        .set({
          status: JobStatus.Completed,
          storyScript: result.storyScript,
          // audioUrl: result.audioPath, // We don't need these local paths anymore
          // subtitlesUrl: result.subtitlesPath,
          // Store ONLY the internal MinIO key/path (never a MinIO URL, never a signed URL)
          // NOTE: We reuse signedUrl column to store the internal key for backward compatibility
          // (DB user does not have permission to add new columns in production).
          signedUrl: uploadResult.key,
          signedUrlExpiresAt: null,
          completedAt: new Date(),
          metadata: {
            ...metadata,
            progress: 100,
            message: 'Video generation complete',
            stage: 'complete',
            lastProgressAtMs: Date.now(),
            usage: result.usage,
            cost: result.cost,
            storage: {
              videoKey: uploadResult.key,
            },
            timings,
          },
        } as any)
        .where(eq(videoJobs.id, jobId));

      this.logger.log(`Job ${jobId} completed successfully. Video key: ${uploadResult.key}`);
      this.logTimingSummary(jobId, timings);

      // Record metrics for successful job
      jobMetricsCollector.recordJobTiming(jobId, timings as JobTiming);
      healthMonitor.recordSuccess();
    } catch (error) {
      this.logger.error(`Job ${jobId} failed:`, error);
      timings.failedAtMs = Date.now();

      // Record metrics for failed job
      jobMetricsCollector.recordJobTiming(jobId, timings as JobTiming);
      jobMetricsCollector.recordError(error instanceof Error ? error : String(error));
      jobMetricsCollector.recordRetry(jobId, attemptCount);
      healthMonitor.recordFailure();

      await this.updateStatus(jobId, JobStatus.Failed, {
        errorMessage: error instanceof Error ? error.message : 'Video generation failed',
        metadata: {
          ...metadata,
          progress: 0,
          message: 'Video generation failed',
          stage: 'failed',
          lastProgressAtMs: Date.now(),
          timings,
        },
      });
      this.logTimingSummary(jobId, timings);
    }
  }

  private logTimingSummary(jobId: string, timings: JobTimings): void {
    const duration = (start?: number, end?: number) =>
      start && end ? Math.max(0, end - start) : undefined;

    const summary = {
      storyMs: duration(timings.storyStartedAtMs, timings.storyCompletedAtMs),
      ttsMs: duration(timings.ttsStartedAtMs, timings.ttsCompletedAtMs),
      subtitlesMs: duration(timings.subtitlesStartedAtMs, timings.subtitlesCompletedAtMs),
      renderMs: duration(timings.renderStartedAtMs, timings.renderCompletedAtMs),
      totalMs: duration(timings.generationStartedAtMs, timings.generationCompletedAtMs),
      failedAtMs: timings.failedAtMs,
    };

    this.logger.log(`Job ${jobId} timing summary: ${JSON.stringify(summary)}`);
  }

  /**
   * Save listing from preview data
   */
  private async saveListingFromPreview(data: ScrapedListing): Promise<{ id: string }> {
    if (!data.externalId || !data.source || !data.sourceUrl || !data.title) {
      this.logger.warn('Scraped listing is missing required identifiers; aborting save.', {
        externalId: data.externalId,
        source: data.source,
        sourceUrl: data.sourceUrl,
        title: data.title,
      });
      throw new BadRequestException('Scraped listing is missing required identifiers.');
    }

    const lastScrapedAt = (() => {
      const d = new Date((data as any).scrapedAt);
      return isNaN(d.getTime()) ? new Date() : d;
    })();

    const rawData = (() => {
      const existing = (data.rawData ?? {}) as Record<string, unknown>;
      if (data.details && !('details' in existing)) {
        return { ...existing, details: data.details };
      }
      return existing;
    })();

    // Check if listing already exists
    const [existing] = await this.db
      .select()
      .from(listings)
      .where(
        and(
          eq(listings.externalId, data.externalId),
          eq(listings.source, data.source as any)
        )
      )
      .limit(1);

    if (existing) {
      const hasImages = Array.isArray(existing.images) && existing.images.length > 0;
      const incomingImages = data.images ?? [];
      if (!hasImages && incomingImages.length > 0) {
        await this.db
          .update(listings)
          .set({
            images: incomingImages as any,
            rawData,
            lastScrapedAt,
            updatedAt: new Date(),
          } as any)
          .where(eq(listings.id, existing.id));
      }
      return existing as { id: string };
    }

    // Create new listing
    const [newListing] = await this.db
      .insert(listings)
      .values({
        id: randomUUID(),
        externalId: data.externalId,
        source: data.source as any,
        sourceUrl: data.sourceUrl,
        title: data.title,
        description: data.description,
        price: data.price?.toString(),
        priceType: data.priceType as any,
        propertyType: (data.propertyType as any) || 'other',
        bedrooms: data.bedrooms,
        bathrooms: data.bathrooms,
        livingArea: data.livingArea?.toString(),
        landArea: data.landArea?.toString(),
        yearBuilt: data.yearBuilt,
        energyRating: data.energyRating,
        address: data.address,
        city: data.city,
        postalCode: data.postalCode,
        province: data.province,
        country: data.country || 'Belgium',
        latitude: data.latitude?.toString(),
        longitude: data.longitude?.toString(),
        images: data.images as any,
        features: data.features as any,
        rawData,
        lastScrapedAt,
      } as NewListing)
      .returning();

    return newListing;
  }

  // ============================================================================
  // Original Methods (kept for backwards compatibility)
  // ============================================================================

  async createJob(userId: string, dto: CreateJobDto): Promise<VideoJob> {
    const source = this.getSourceFromUrl(dto.url);
    const now = new Date();
    const cacheHours = this.config.get<number>('jobs.cacheHours', 24);
    const cacheKey = this.getCacheKey(dto.url);

    await this.enforceDailyLimit(userId);

    const cachedId = await this.cache.get(cacheKey);
    if (cachedId) {
      const cachedJob = await this.findById(cachedId);
      if (cachedJob && this.isWithinHours(cachedJob.createdAt, cacheHours)) {
        return cachedJob;
      }
    }

    const existing = await this.findRecentByUrl(userId, dto.url, cacheHours);
    if (existing) {
      await this.cache.set(cacheKey, existing.id, cacheHours * 60 * 60);
      return existing;
    }

    const duration = this.clampDuration(dto.duration);
    const correlationId = randomUUID();
    const { assetRetentionUntil, scrapeDataRetentionUntil } = this.getRetentionDates(now);

    const [job] = await this.db
      .insert(videoJobs)
      .values({
        sourceUrl: dto.url,
        source,
        requestedBy: userId,
        attested: dto.attested,
        language: dto.language || VideoLanguage.Nl,
        style: dto.style || VideoStyle.Modern,
        duration,
        status: JobStatus.Pending,
        attemptCount: 0,
        correlationId,
        assetRetentionUntil,
        scrapeDataRetentionUntil,
      } as any)
      .returning();

    await this.cache.set(cacheKey, job.id, cacheHours * 60 * 60);

    const disableRendering = this.config.get<boolean>('jobs.disableRendering', false);
    if (disableRendering) {
      return this.updateStatus(job.id, JobStatus.Failed, {
        errorMessage: 'Video rendering disabled by configuration',
      });
    }

    await this.enqueueJob(job, dto);
    return job;
  }

  /**
   * Create a video job directly from an existing listing (no re-scraping)
   * This is the preferred method when creating videos from listings the user already has
   */
  async createJobFromListing(userId: string, dto: CreateFromListingDto): Promise<VideoJob> {
    await this.enforceDailyLimit(userId);

    // Fetch the listing from database
    const [listing] = await this.db
      .select()
      .from(listings)
      .where(eq(listings.id, dto.listingId))
      .limit(1);

    if (!listing) {
      throw new NotFoundException(`Listing with ID ${dto.listingId} not found`);
    }

    this.logger.log(`Creating video job from existing listing ${dto.listingId} (URL: ${listing.sourceUrl})`);

    const now = new Date();
    const correlationId = randomUUID();
    const { assetRetentionUntil, scrapeDataRetentionUntil } = this.getRetentionDates(now);

    const duration = this.clampDuration(dto.duration);
    const language = dto.language || VideoLanguage.Nl;
    const style = dto.style || VideoStyle.Modern;
    const voiceId = dto.voiceId?.trim() || undefined;
    const renderEngine = dto.renderEngine || 'ffmpeg';

    // Create job in AwaitingApproval status with listing data already attached
    const [job] = await this.db
      .insert(videoJobs)
      .values({
        id: randomUUID(),
        sourceUrl: listing.sourceUrl,
        source: listing.source as ListingSource,
        requestedBy: userId,
        attested: dto.attested,
        language,
        style,
        duration,
        voiceId,
        renderEngine,
        musicId: dto.musicId?.trim() || undefined,
        musicVolume: typeof dto.musicVolume === 'number' ? Math.min(1, Math.max(0, dto.musicVolume)) : undefined,
        avatarConfig: dto.avatar || undefined,
        status: JobStatus.AwaitingApproval,
        attemptCount: 0,
        correlationId,
        assetRetentionUntil,
        scrapeDataRetentionUntil,
        listingId: listing.id,
        previewData: this.buildPreviewFromListing(listing) as any,
        metadata: {
          timings: {
            scrapeStartedAtMs: Date.now(),
            scrapeCompletedAtMs: Date.now(), // Already scraped, so instant
            generationStartedAtMs: undefined,
          },
          message: 'Video ready for generation. Click approve to start.',
          progress: 0,
          stage: 'awaiting_approval',
        },
      } as any)
      .returning();

    this.logger.log(`Job ${job.id} created from listing ${dto.listingId}, ready for approval`);

    return job;
  }

  async getJob(userId: string, id: string): Promise<VideoJob> {
    const job = await this.findById(id);
    if (!job) {
      throw new NotFoundException('Job not found');
    }
    if (job.requestedBy && job.requestedBy !== userId) {
      throw new NotFoundException('Job not found');
    }
    return this.markStuckIfNeeded(job);
  }

  async cleanupExpired(): Promise<{ signedUrlsCleared: number }> {
    const nowIso = new Date().toISOString();
    const cleared = await this.db
      .update(videoJobs)
      .set({
        signedUrl: null,
      } as any)
      .where(
        and(
          sql`${videoJobs.signedUrlExpiresAt} IS NOT NULL`,
          sql`${videoJobs.signedUrlExpiresAt} < ${nowIso}`
        )
      )
      .returning({ id: videoJobs.id });

    return { signedUrlsCleared: cleared.length };
  }

  async cleanupStuckJobs(): Promise<{ stuckJobsCleared: number }> {
    // Defines "stuck" as jobs in processing state for more than 1 hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const processingStatuses = [
      JobStatus.Scraping,
      JobStatus.GeneratingStory,
      JobStatus.GeneratingVoice,
      JobStatus.GeneratingSubtitles,
      JobStatus.Rendering,
    ];

    const stuckJobs = await this.db
      .update(videoJobs)
      .set({
        status: JobStatus.Failed,
        errorMessage: 'Job timed out (stuck in processing for > 1h)',
        metadata: sql`jsonb_set(
            COALESCE(${videoJobs.metadata}, '{}'::jsonb),
            '{message}',
            '"Job cleanup: Timed out"'
        )`,
      } as any)
      .where(
        and(
          inArray(videoJobs.status, processingStatuses as any[]),
          lt(videoJobs.createdAt, oneHourAgo)
        )
      )
      .returning({ id: videoJobs.id });

    if (stuckJobs.length > 0) {
      this.logger.warn(`Cleaned up ${stuckJobs.length} stuck jobs: ${stuckJobs.map(j => j.id).join(', ')}`);
    }

    return { stuckJobsCleared: stuckJobs.length };
  }

  async getStuckJobs(limit: number = 50): Promise<VideoJob[]> {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const processingStatuses = [
      JobStatus.Scraping,
      JobStatus.GeneratingStory,
      JobStatus.GeneratingVoice,
      JobStatus.GeneratingSubtitles,
      JobStatus.Rendering,
    ];

    return this.db
      .select()
      .from(videoJobs)
      .where(
        and(
          inArray(videoJobs.status, processingStatuses as any[]),
          lt(videoJobs.createdAt, oneHourAgo)
        )
      )
      .orderBy(desc(videoJobs.createdAt))
      .limit(Math.min(200, Math.max(1, Number(limit) || 50)));
  }

  async getExpiredJobs(limit: number = 50): Promise<VideoJob[]> {
    const nowIso = new Date().toISOString();
    return this.db
      .select()
      .from(videoJobs)
      .where(
        and(
          sql`${videoJobs.signedUrlExpiresAt} IS NOT NULL`,
          sql`${videoJobs.signedUrlExpiresAt} < ${nowIso}`
        )
      )
      .orderBy(desc(videoJobs.createdAt))
      .limit(Math.min(200, Math.max(1, Number(limit) || 50)));
  }


  async updateFromWebhook(payload: {
    jobId: string;
    status: string;
    listingId?: string;
    videoId?: string;
    signedUrl?: string;
    signedUrlExpiresAt?: string;
    assetRetentionUntil?: string;
    scrapeDataRetentionUntil?: string;
    error?: string;
    metadata?: Record<string, unknown>;
  }): Promise<VideoJob> {
    const job = await this.findById(payload.jobId);
    if (!job) {
      throw new NotFoundException('Job not found');
    }

    if (job.status === JobStatus.Cancelled || job.status === JobStatus.Completed) {
      this.logger.warn(
        `Ignoring webhook update for job ${payload.jobId} (status=${job.status})`,
      );
      return job;
    }

    const maxImages = this.config.get<number>('jobs.maxImages', 20);
    const imagesCount = Number(payload.metadata?.imagesCount);
    if (Number.isFinite(imagesCount) && imagesCount > maxImages) {
      return this.updateStatus(payload.jobId, JobStatus.Failed, {
        errorMessage: `Image limit exceeded (${imagesCount}/${maxImages})`,
        metadata: payload.metadata,
      });
    }

    if (payload.metadata?.piiDetected) {
      return this.updateStatus(payload.jobId, JobStatus.Failed, {
        errorMessage: 'PII detected in extracted content',
        metadata: payload.metadata,
      });
    }

    if (payload.status === JobStatus.Failed && payload.metadata?.retryable) {
      const retried = await this.retryJob(payload.jobId);
      if (retried) {
        return retried;
      }
    }

    const signedUrlExpiresAt = payload.signedUrlExpiresAt
      ? new Date(payload.signedUrlExpiresAt)
      : payload.signedUrl
        ? this.getSignedUrlExpiry()
        : undefined;

    return this.updateStatus(payload.jobId, payload.status as any, {
      listingId: payload.listingId,
      videoId: payload.videoId,
      signedUrl: payload.signedUrl,
      signedUrlExpiresAt,
      assetRetentionUntil: payload.assetRetentionUntil ? new Date(payload.assetRetentionUntil) : undefined,
      scrapeDataRetentionUntil: payload.scrapeDataRetentionUntil ? new Date(payload.scrapeDataRetentionUntil) : undefined,
      errorMessage: payload.error,
      metadata: payload.metadata,
    });
  }

  async updateStatus(
    id: string,
    status: string,
    data?: {
      listingId?: string;
      videoId?: string;
      signedUrl?: string;
      signedUrlExpiresAt?: Date;
      assetRetentionUntil?: Date;
      scrapeDataRetentionUntil?: Date;
      errorMessage?: string | null;
      metadata?: Record<string, unknown>;
    },
  ): Promise<VideoJob> {
    const [job] = await this.db
      .update(videoJobs)
      .set({
        status: status as any,
        listingId: data?.listingId ?? undefined,
        videoId: data?.videoId ?? undefined,
        signedUrl: data?.signedUrl ?? undefined,
        signedUrlExpiresAt: data?.signedUrlExpiresAt ?? undefined,
        assetRetentionUntil: data?.assetRetentionUntil ?? undefined,
        scrapeDataRetentionUntil: data?.scrapeDataRetentionUntil ?? undefined,
        errorMessage: data?.errorMessage ?? undefined,
        metadata: data?.metadata ?? undefined,
        ...(status === JobStatus.Completed && { completedAt: new Date() }),
      } as any)
      .where(eq(videoJobs.id, id))
      .returning();

    if (!job) {
      throw new NotFoundException('Job not found');
    }

    // Send progress update to n8n if configured
    await this.notifyN8nProgress(job, status, data?.metadata);

    return job;
  }

  /**
   * Send progress update to n8n webhook
   */
  private async notifyN8nProgress(
    job: VideoJob,
    status: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    const n8nWebhookUrl = this.config.get<string>('N8N_WEBHOOK_URL');
    if (!n8nWebhookUrl) {
      return; // n8n integration not configured
    }

    try {
      const { progress, stage, message } = this.extractProgressInfo(job, status, metadata);

      const payload = {
        jobId: job.id,
        status: status === JobStatus.Completed ? 'completed' :
          status === JobStatus.Failed ? 'failed' : 'processing',
        stage,
        progress,
        message,
        metadata: metadata || {},
        timestamp: new Date().toISOString(),
      };

      // Send to n8n webhook update endpoint
      await fetch(`${n8nWebhookUrl}/job-update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      this.logger.debug(`[n8n] Progress update sent: job=${job.id}, progress=${progress}%, stage=${stage}`);
    } catch (error) {
      // Don't fail job if n8n notification fails
      this.logger.warn(`[n8n] Failed to send progress update for job ${job.id}:`, error);
    }
  }

  /**
   * Extract progress information from job status and metadata
   */
  private extractProgressInfo(
    job: VideoJob,
    status: string,
    metadata?: Record<string, unknown>,
  ): { progress: number; stage: string; message: string } {
    const jobMetadata = (job as any).metadata || {};
    const combinedMetadata = { ...jobMetadata, ...metadata };

    // Extract stage from metadata
    const stage = combinedMetadata.stage as string || this.mapStatusToStage(status);

    // Calculate progress based on stage
    const progress = combinedMetadata.progress as number || this.mapStageToProgress(stage);

    // Get message from metadata or use default
    const message = (combinedMetadata.message as string) || this.getDefaultMessage(stage);

    return { progress, stage, message };
  }

  /**
   * Map job status to pipeline stage
   */
  private mapStatusToStage(status: string): string {
    const stageMap: Record<string, string> = {
      [JobStatus.Scraping]: 'scraping',
      [JobStatus.GeneratingStory]: 'story',
      [JobStatus.GeneratingVoice]: 'tts',
      [JobStatus.GeneratingSubtitles]: 'subtitles',
      [JobStatus.Rendering]: 'render',
      [JobStatus.AwaitingApproval]: 'awaiting_approval',
      [JobStatus.Pending]: 'pending',
      [JobStatus.Completed]: 'complete',
      [JobStatus.Failed]: 'error',
    };
    return stageMap[status] || 'unknown';
  }

  /**
   * Map pipeline stage to progress percentage
   */
  private mapStageToProgress(stage: string): number {
    const progressMap: Record<string, number> = {
      'scraping': 10,
      'awaiting_approval': 0,
      'pending': 0,
      'story': 25,
      'tts': 50,
      'avatar': 65,
      'subtitles': 65,
      'render': 75,
      'complete': 100,
      'error': 0,
    };
    return progressMap[stage] || 0;
  }

  /**
   * Get default progress message for stage
   */
  private defaultMessage(stage: string): string {
    const messages: Record<string, string> = {
      'scraping': 'Extracting listing data...',
      'awaiting_approval': 'Ready for approval',
      'pending': 'Job queued',
      'story': 'Generating narration script...',
      'tts': 'Creating voice narration...',
      'avatar': 'Generating avatar video...',
      'subtitles': 'Generating subtitles...',
      'render': 'Rendering video...',
      'complete': 'Video ready!',
      'error': 'An error occurred',
    };
    return messages[stage] || 'Processing...';
  }

  private getDefaultMessage(stage: string): string {
    const messages: Record<string, string> = {
      'scraping': 'Extracting listing data...',
      'awaiting_approval': 'Ready for approval',
      'pending': 'Job queued',
      'story': 'Generating narration script...',
      'tts': 'Creating voice narration...',
      'avatar': 'Generating avatar video...',
      'subtitles': 'Generating subtitles...',
      'render': 'Rendering video...',
      'complete': 'Video ready!',
      'error': 'An error occurred',
    };
    return messages[stage] || 'Processing...';
  }

  private async enqueueJob(job: VideoJob, dto: CreateJobDto): Promise<void> {
    const payload = {
      jobId: job.id,
      url: dto.url,
      language: job.language,
      style: job.style,
      duration: job.duration,
      correlationId: job.correlationId,
    };

    const queued = await this.queue.publishScrape(job.source, payload);
    if (!queued) {
      await this.updateStatus(job.id, JobStatus.Failed, {
        errorMessage: 'Queue unavailable. Job not dispatched.',
      });
      return;
    }

    await this.incrementAttempt(job.id);
  }

  private async findRecentByUrl(
    userId: string,
    url: string,
    cacheHours: number,
  ): Promise<VideoJob | null> {
    const since = this.getSinceDate(cacheHours);
    const [job] = await this.db
      .select()
      .from(videoJobs)
      .where(
        and(
          eq(videoJobs.sourceUrl, url),
          eq(videoJobs.requestedBy, userId),
          gte(videoJobs.createdAt, since),
        ),
      )
      .orderBy(desc(videoJobs.createdAt))
      .limit(1);
    return job || null;
  }

  private async enforceDailyLimit(userId: string): Promise<void> {
    // Bypass limit in development
    if (this.config.get('NODE_ENV') === 'development') {
      return;
    }

    const limit = this.config.get<number>('jobs.rateLimitPerDay', 10);
    const since = this.getSinceDate(24);
    const [countResult] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(videoJobs)
      .where(
        and(eq(videoJobs.requestedBy, userId), gte(videoJobs.createdAt, since)),
      );
    const count = Number(countResult.count);
    if (count >= limit) {
      throw new HttpException('Daily job limit reached', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private getSourceFromUrl(url: string): ListingSource {
    let hostname: string;
    try {
      hostname = new URL(url).hostname.toLowerCase();
    } catch {
      throw new BadRequestException('Invalid URL');
    }

    if (hostname.includes('immoweb.be')) return ListingSource.Immoweb;
    if (hostname.includes('immoscoop.be')) return ListingSource.Immoscoop;
    if (hostname.includes('zimmo.be')) return ListingSource.Zimmo;
    if (hostname.includes('hillewaere')) return ListingSource.Hillewaere;
    if (hostname.includes('heylen')) return ListingSource.Heylen;
    if (hostname.includes('swevers.be')) return ListingSource.Swevers;

    throw new BadRequestException('Unsupported listing source');
  }

  private clampDuration(duration?: number): number {
    const min = this.config.get<number>('jobs.duration.min', 30);
    const max = this.config.get<number>('jobs.duration.max', 180);
    const fallback = this.config.get<number>('jobs.duration.default', 45);
    if (!duration) return fallback;
    return Math.min(max, Math.max(min, duration));
  }

  private getRetentionDates(baseDate: Date): {
    assetRetentionUntil: Date;
    scrapeDataRetentionUntil: Date;
  } {
    const assetDays = this.config.get<number>('jobs.assetRetentionDays', 90);
    const scrapeHours = this.config.get<number>('jobs.scrapeDataRetentionHours', 24);
    const assetRetentionUntil = new Date(baseDate);
    assetRetentionUntil.setDate(assetRetentionUntil.getDate() + assetDays);
    const scrapeDataRetentionUntil = new Date(baseDate);
    scrapeDataRetentionUntil.setHours(scrapeDataRetentionUntil.getHours() + scrapeHours);
    return { assetRetentionUntil, scrapeDataRetentionUntil };
  }

  private getSignedUrlExpiry(): Date {
    const ttlHours = this.config.get<number>('jobs.signedUrlTtlHours', 24);
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + ttlHours);
    return expiresAt;
  }

  private getPublicVideoUrl(localPath: string): string {
    const filename = localPath.split('/').pop();
    const baseUrl = this.config.get<string>('APP_URL') || 'http://localhost:3002';
    return `${baseUrl}/api/static/videos/${filename}`;
  }

  private getCacheKey(url: string): string {
    return `jobs:url:${encodeURIComponent(url)}`;
  }

  private getSinceDate(hours: number): Date {
    const since = new Date();
    since.setHours(since.getHours() - hours);
    return since;
  }

  private isWithinHours(date: Date, hours: number): boolean {
    return date >= this.getSinceDate(hours);
  }

  private async findById(id: string): Promise<VideoJob | null> {
    const [job] = await this.db
      .select()
      .from(videoJobs)
      .where(eq(videoJobs.id, id))
      .limit(1);
    return job || null;
  }

  private async incrementAttempt(jobId: string): Promise<void> {
    await this.db
      .update(videoJobs)
      .set({
        attemptCount: sql`${videoJobs.attemptCount} + 1`,
      } as any)
      .where(eq(videoJobs.id, jobId));
  }

  async retryJob(jobId: string): Promise<VideoJob | null> {
    const maxAttempts = 3;
    const job = await this.findById(jobId);
    if (!job) return null;
    if (job.status !== JobStatus.Failed) {
      return null;
    }
    if (job.attemptCount >= maxAttempts) {
      return this.updateStatus(jobId, JobStatus.Failed, {
        errorMessage: 'Retry limit reached',
      });
    }

    await this.enqueueJob(job, {
      url: job.sourceUrl,
      attested: true,
      language: job.language,
      style: job.style,
      duration: job.duration,
    });

    return this.updateStatus(jobId, JobStatus.Pending, {
      errorMessage: null,
    });
  }

  private isProcessingStatus(status?: string | null): boolean {
    return [
      JobStatus.Scraping,
      JobStatus.GeneratingStory,
      JobStatus.GeneratingVoice,
      JobStatus.GeneratingSubtitles,
      JobStatus.Rendering,
    ].includes(status as any);
  }

  private getProgressTimeoutMs(): number {
    const minutes = this.config.get<number>('jobs.progressTimeoutMinutes', 30);
    return Math.max(1, minutes) * 60 * 1000;
  }

  private async markStuckIfNeeded(job: VideoJob): Promise<VideoJob> {
    if (!this.isProcessingStatus(job.status)) return job;
    const metadata = (job.metadata ?? {}) as Record<string, any>;
    const lastProgressAtMs =
      typeof metadata.lastProgressAtMs === 'number'
        ? metadata.lastProgressAtMs
        : typeof metadata.timings?.generationStartedAtMs === 'number'
          ? metadata.timings.generationStartedAtMs
          : job.createdAt?.getTime();
    if (!lastProgressAtMs) return job;
    const timeoutMs = this.getProgressTimeoutMs();
    if (Date.now() - lastProgressAtMs < timeoutMs) return job;

    this.logger.warn(`Job ${job.id} timed out (no progress for ${timeoutMs}ms)`);
    return this.updateStatus(job.id, JobStatus.Failed, {
      errorMessage: 'Job timed out (no progress updates)',
      metadata: {
        ...metadata,
        stage: 'failed',
        message: 'Job timed out (no progress updates)',
        lastProgressAtMs: Date.now(),
      },
    });
  }

  private buildPreviewFromListing(listing: Listing): ScrapedListing {
    const rawData = (listing.rawData ?? {}) as Record<string, unknown>;
    const details = (rawData as { details?: Record<string, Record<string, string>> } | null)
      ?.details;
    const scrapedAt = listing.lastScrapedAt ?? listing.updatedAt ?? listing.createdAt ?? new Date();
    const imagesFromListing = Array.isArray(listing.images) ? listing.images : [];
    const images =
      imagesFromListing.length > 0
        ? (imagesFromListing as ScrapedListing['images'])
        : this.extractImagesFromRawData(rawData);

    const toNumber = (value: unknown): number | undefined => {
      if (value === null || value === undefined) return undefined;
      const num = Number(value);
      return Number.isNaN(num) ? undefined : num;
    };

    return {
      externalId: listing.externalId,
      source: listing.source as ScrapedListing['source'],
      sourceUrl: listing.sourceUrl,
      title: listing.title,
      description: listing.description ?? undefined,
      price: toNumber(listing.price),
      priceType: listing.priceType ?? undefined,
      propertyType: listing.propertyType ?? undefined,
      bedrooms: listing.bedrooms ?? undefined,
      bathrooms: listing.bathrooms ?? undefined,
      livingArea: toNumber(listing.livingArea),
      landArea: toNumber(listing.landArea),
      yearBuilt: listing.yearBuilt ?? undefined,
      energyRating: listing.energyRating ?? undefined,
      address: listing.address ?? undefined,
      city: listing.city ?? undefined,
      postalCode: listing.postalCode ?? undefined,
      province: listing.province ?? undefined,
      country: listing.country ?? undefined,
      latitude: toNumber(listing.latitude),
      longitude: toNumber(listing.longitude),
      images,
      features: (listing.features ?? undefined) as ScrapedListing['features'],
      details,
      rawData,
      scrapedAt,
    };
  }

  private extractImagesFromRawData(rawData: Record<string, unknown>): ScrapedListing['images'] {
    const images: Array<{ url: string; alt?: string; isMain?: boolean }> = [];
    const seen = new Set<string>();

    const pushImage = (url?: string, alt?: string, isMain?: boolean) => {
      if (!url) return;
      if (seen.has(url)) return;
      seen.add(url);
      images.push({ url, alt, isMain: isMain ?? images.length === 0 });
    };

    const addFromArray = (items: unknown[]) => {
      items.forEach((item, index) => {
        if (typeof item === 'string') {
          pushImage(item, undefined, index === 0);
          return;
        }
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const url =
            (obj.url as string | undefined) ||
            (obj.largeUrl as string | undefined) ||
            (obj.mediumUrl as string | undefined) ||
            (obj.smallUrl as string | undefined) ||
            (obj.src as string | undefined);
          pushImage(url, obj.alt as string | undefined, obj.isMain as boolean | undefined);
        }
      });
    };

    const rawImages = rawData.images;
    if (Array.isArray(rawImages)) {
      addFromArray(rawImages);
    }

    const classified = rawData.classified as Record<string, unknown> | undefined;
    const media = classified?.media as Record<string, unknown> | undefined;
    const pictures = media?.pictures as unknown;
    if (Array.isArray(pictures)) {
      addFromArray(pictures);
    }


    const jsonLd = rawData.jsonLd as Record<string, unknown> | undefined;
    const jsonLdImages = jsonLd?.image;
    if (Array.isArray(jsonLdImages)) {
      addFromArray(jsonLdImages);
    } else if (typeof jsonLdImages === 'string') {
      pushImage(jsonLdImages, undefined, images.length === 0);
    }

    return images;
  }

  // ============================================================================
  // Worker Helpers (Public for JobsConsumer)
  // ============================================================================

  async getJobById(id: string): Promise<VideoJob | null> {
    return this.findById(id);
  }

  async updateJobProgress(jobId: string, progress: any): Promise<void> {
    const job = await this.findById(jobId);
    if (!job) return;

    // Map progress stages to job statuses
    // Supports both legacy stages and new render-service stages
    const statusMap: Record<string, string> = {
      // Legacy stages
      story: JobStatus.GeneratingStory,
      tts: JobStatus.GeneratingVoice,
      subtitles: JobStatus.GeneratingSubtitles,
      render: JobStatus.Rendering,
      complete: JobStatus.Completed,
      // New render-service stages
      queued: JobStatus.Rendering,
      preparing: JobStatus.Rendering,
      downloading_assets: JobStatus.Rendering,
      generating_audio: JobStatus.Rendering,
      rendering_video: JobStatus.Rendering,
      compositing: JobStatus.Rendering,
      encoding: JobStatus.Rendering,
      uploading: JobStatus.Uploading,
      completed: JobStatus.Completed,
      failed: JobStatus.Failed,
      cancelled: JobStatus.Cancelled,
    };

    const metadata = (job.metadata ?? {}) as Record<string, any>;
    const timings = (metadata.timings ?? {}) as JobTimings;
    const nowMs = Date.now();

    // Merge with existing metadata to preserve render progress data
    const existingSteps = Array.isArray(metadata.steps) ? metadata.steps : [];
    const newStep = progress.metadata?.step;
    const steps = newStep
      ? [...existingSteps, { ts: nowMs, ...newStep }]
      : existingSteps;

    const updatedMetadata = {
      ...metadata,
      ...progress.metadata,
      progress: progress.progress ?? metadata.progress,
      message: progress.message ?? metadata.message,
      stage: progress.stage ?? metadata.stage,
      lastProgressAtMs: nowMs,
      steps,
    };

    // Update timings logic
    if (progress.stage === 'story') {
      timings.storyStartedAtMs ??= nowMs;
    } else if (progress.stage === 'tts') {
      timings.storyCompletedAtMs ??= nowMs;
      timings.ttsStartedAtMs ??= nowMs;
    } else if (progress.stage === 'subtitles') {
      timings.ttsCompletedAtMs ??= nowMs;
      timings.subtitlesStartedAtMs ??= nowMs;
    } else if (progress.stage === 'render' || progress.stage === 'rendering_video') {
      timings.subtitlesCompletedAtMs ??= nowMs;
      timings.renderStartedAtMs ??= nowMs;
    }

    (updatedMetadata as any).timings = timings;

    const newStatus = statusMap[progress.stage];
    if (newStatus && newStatus !== JobStatus.Completed) {
      await this.db
        .update(videoJobs)
        .set({
          status: newStatus,
          metadata: updatedMetadata,
        } as any)
        .where(eq(videoJobs.id, jobId));
    } else if (newStatus === JobStatus.Completed || newStatus === JobStatus.Failed || newStatus === JobStatus.Cancelled) {
      // For terminal states, only update metadata (status is handled by dedicated methods)
      await this.db
        .update(videoJobs)
        .set({
          metadata: updatedMetadata,
        } as any)
        .where(eq(videoJobs.id, jobId));
    } else {
      // No status mapping, just update metadata
      await this.db
        .update(videoJobs)
        .set({
          metadata: updatedMetadata,
        } as any)
        .where(eq(videoJobs.id, jobId));
    }
  }

  async handleJobFailure(jobId: string, error: any): Promise<void> {
    const job = await this.findById(jobId);
    if (!job) return;

    const metadata = (job.metadata ?? {}) as Record<string, any>;
    const timings = (metadata.timings ?? {}) as JobTimings;
    timings.failedAtMs = Date.now();

    await this.updateStatus(jobId, JobStatus.Failed, {
      errorMessage: error instanceof Error ? error.message : 'Processing failed',
      metadata: {
        ...metadata,
        progress: 0,
        message: 'Processing failed',
        stage: 'failed',
        lastProgressAtMs: Date.now(),
        timings,
      },
    });
  }

  /**
   * Get health metrics for monitoring dashboard
   */
  async getHealthMetrics() {
    const metrics = jobMetricsCollector.calculateMetrics();
    const healthSummary = healthMonitor.getHealthSummary();
    const recentAlerts = healthMonitor.getRecentAlerts(10);

    return {
      ...metrics,
      healthSummary,
      recentAlerts,
      circuitBreakerState: this.videoGenerationCircuitBreaker.getState(),
      circuitBreakerFailures: this.videoGenerationCircuitBreaker.getFailureCount(),
    };
  }

  /**
   * Perform immediate health check
   */
  async performHealthCheck() {
    const result = await healthMonitor.performHealthCheck();

    this.jobLogger.info('Health check completed', {
      isHealthy: result.isHealthy,
      checks: result.checks,
      recommendations: result.recommendations,
    });

    return result;
  }
}
