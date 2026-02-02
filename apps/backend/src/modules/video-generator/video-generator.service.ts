/**
 * Video Generator Service
 * Orchestrates the complete video generation pipeline
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorytellerService, type StoryOptions } from '../ai/storyteller.service';
import { TTSService, type TTSOptions } from '../ai/tts.service';
import { MusicService } from '../ai/music.service';
import { SubtitleService } from './subtitle.service';
import { FFmpegService, type VideoResult } from './ffmpeg.service';
import { HiggsfieldService } from '../higgsfield/higgsfield.service';
import { KlingAiService } from '../klingai/klingai.service';
import { FalAiService } from '../falai/falai.service';
import { HeyGenService, type HeyGenVideoResult } from '../heygen/heygen.service';
import { ReplicateService, type ReplicateModel } from '../ai/replicate.service';
import type { ScrapedListing } from '../scraper/dto/scraped-listing.dto';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';

export interface VideoGenerationOptions {
  language: 'nl' | 'fr' | 'en';
  style: 'reels' | 'landscape' | 'square';
  duration: number; // Target duration in seconds
  storyStyle?: 'professional' | 'casual' | 'luxury' | 'energetic';
  motionProfile?: 'classic' | 'modern';
  renderer?: 'ffmpeg'; // Note: 'remotion' renderer removed - use render-service for Remotion rendering
  voiceId?: string;
  musicId?: string;
  musicVolume?: number;
  avatarConfig?: {
    enabled: boolean;
    provider?: 'heygen' | 'higgsfield' | 'falai' | 'klingai' | 'replicate';
    avatarId?: string;
    customAvatarImage?: string;
    position: 'left' | 'right';
    scale: number;
    backgroundType?: 'transparent' | 'blur' | 'brand' | 'custom';
    backgroundPath?: string;
    voiceId?: string;
  };
}

export interface VideoGenerationProgress {
  stage: 'story' | 'tts' | 'avatar' | 'subtitles' | 'render' | 'complete';
  progress: number; // 0-100
  message: string;
}

export interface VideoGenerationResult {
  videoPath: string;
  duration: number;
  storyScript: string;
  audioPath: string;
  subtitlesPath: string;
  width: number;
  height: number;
  usage?: Record<string, unknown>;
  cost?: {
    currency: 'USD';
    totalUsd: number;
    breakdown: Record<string, number>;
  };
}

export interface AudioSubtitlesResult {
  audioPath: string;
  subtitlesPath: string;
  durationSeconds: number;
  usage?: Record<string, unknown>;
  cost?: {
    currency: 'USD';
    totalUsd: number;
    breakdown: Record<string, number>;
  };
}

@Injectable()
export class VideoGeneratorService {
  private readonly logger = new Logger(VideoGeneratorService.name);
  private readonly avatarTimeoutMs: number;
  private readonly replicateAvatarModel: string;
  private readonly replicateAvatarResolution: string;
  private readonly replicateAvatarEnabled: boolean;
  private readonly replicateNanoBananaModel: string;

  constructor(
    private readonly config: ConfigService,
    private readonly storyteller: StorytellerService,
    private readonly tts: TTSService,
    private readonly music: MusicService,
    private readonly subtitles: SubtitleService,
    private readonly ffmpeg: FFmpegService,
    private readonly higgsfield: HiggsfieldService,
    private readonly klingAi: KlingAiService,
    private readonly falAi: FalAiService,
    private readonly heygen: HeyGenService,
    private readonly replicate: ReplicateService
  ) {
    const timeoutMs = Number(this.config.get<string>('AVATAR_TIMEOUT_MS') || 90000);
    this.avatarTimeoutMs = Number.isFinite(timeoutMs) ? timeoutMs : 90000;
    this.replicateAvatarModel = this.config.get<string>('REPLICATE_FABRIC_MODEL') || 'veed/fabric-1.0';
    this.replicateAvatarResolution = this.normalizeFabricResolution(
      this.config.get<string>('REPLICATE_FABRIC_RESOLUTION') || '720p'
    );
    this.replicateAvatarEnabled = this.config.get<string>('REPLICATE_AVATAR_ENABLED') !== 'false';
    this.replicateNanoBananaModel = this.config.get<string>('REPLICATE_NANO_BANANA_MODEL') || 'google/nano-banana-pro';
  }

  private async generateReplicateAvatar(options: { image: string; audioPath: string }) {
    if (!this.replicateAvatarEnabled) {
      throw new Error('Replicate avatar is disabled (REPLICATE_AVATAR_ENABLED=false)');
    }

    this.warnIfUnsupportedAudio(options.audioPath);

    const audioInput = this.createReplicateInputFile(options.audioPath, 'audio');
    const imageInput = await this.createReplicateInputImage(options.image);

    const output = await this.replicate.run<unknown>(this.replicateAvatarModel as ReplicateModel, {
      image: imageInput,
      audio: audioInput,
      resolution: this.replicateAvatarResolution,
    });

    return { videoUrl: this.replicate.unwrapOutputUrl(output) };
  }

  private normalizeFabricResolution(value: string): '480p' | '720p' {
    return value === '480p' ? '480p' : '720p';
  }

  private createReplicateInputFile(filePath: string, kind: 'audio' | 'image') {
    if (!filePath || !fs.existsSync(filePath)) {
      throw new Error(`Replicate ${kind} file missing: ${filePath}`);
    }
    return fs.createReadStream(filePath);
  }

  private async createReplicateInputImage(image: string) {
    if (image.startsWith('http://') || image.startsWith('https://')) {
      this.warnIfUnsupportedImage(image);
      return image;
    }

    if (image.startsWith('data:')) {
      const [meta, data] = image.split(',', 2);
      const ext = meta?.includes('image/png') ? '.png' : '.jpg';
      const buffer = Buffer.from(data, 'base64');
      const tmpPath = path.join(os.tmpdir(), `replicate_avatar_${Date.now()}${ext}`);
      fs.mkdirSync(path.dirname(tmpPath), { recursive: true });
      fs.writeFileSync(tmpPath, buffer);
      return fs.createReadStream(tmpPath);
    }

    // Fall back to treating it as a local path
    return this.createReplicateInputFile(image, 'image');
  }

  private warnIfUnsupportedAudio(audioPath: string) {
    const ext = path.extname(audioPath).toLowerCase();
    const allowed = ['.mp3', '.wav', '.m4a', '.aac'];
    if (ext && !allowed.includes(ext)) {
      this.logger.warn(`Replicate avatar audio format not in best-practice list: ${ext}`);
    }
  }

  private warnIfUnsupportedImage(imagePathOrUrl: string) {
    const ext = path.extname(imagePathOrUrl.split('?')[0]).toLowerCase();
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    if (ext && !allowed.includes(ext)) {
      this.logger.warn(`Replicate avatar image format not in best-practice list: ${ext}`);
    }
  }

  private async generateReplicateAvatarImage(listing: ScrapedListing, script: string) {
    const prompt = [
      'Photorealistic presenter avatar, upper body, speaking to camera, studio lighting.',
      listing.title ? `Listing: ${listing.title}.` : '',
      listing.city ? `City: ${listing.city}.` : '',
      script ? `Mood: confident, friendly, professional.` : '',
    ].filter(Boolean).join(' ');

    const imageInput = listing.images?.length
      ? (typeof listing.images[0] === 'string'
        ? listing.images[0]
        : listing.images[0]?.url)
      : undefined;
    const output = await this.replicate.run<unknown>(this.replicateNanoBananaModel as ReplicateModel, {
      prompt,
      ...(imageInput ? { image_input: [imageInput] } : {}),
      output_format: 'jpg',
    });

    return this.replicate.unwrapOutputUrl(output);
  }

  /**
   * Generate a complete video from a scraped listing
   */
  async generateVideo(
    listing: ScrapedListing,
    options: VideoGenerationOptions,
    onProgress?: (progress: VideoGenerationProgress) => void
  ): Promise<VideoGenerationResult> {
    const story = await this.generateStoryOnly(listing, options, onProgress);

    // Pass the story usage to the next step to preserve cost tracking
    return this.generateVideoFromScript(listing, story.script, options, onProgress, {
      storyUsage: story.usage
    });
  }

  /**
   * Step 1: Generate Story Script Only
   */
  async generateStoryOnly(
    listing: ScrapedListing,
    options: VideoGenerationOptions,
    onProgress?: (progress: VideoGenerationProgress) => void
  ): Promise<{ script: string; usage: any; wordCount: number }> {
    this.logger.log(`Generating story for: ${listing.title} (${options.language})`);

    if (onProgress) {
      onProgress({ stage: 'story', progress: 5, message: 'Generating intro card...' });
      // Note: Intro card generation is usually parallel, but here we just notify. 
      // The actual intro generation happens in generateVideoFromScript or can be split too.
      // For now, we focus on story.
      onProgress({ stage: 'story', progress: 10, message: 'Generating narration script...' });
    }

    const storyStartedAt = Date.now();
    const minVideoSeconds = this.config.get<number>('jobs.minVideoSeconds', 30);
    const requestedDuration = Math.max(options.duration, minVideoSeconds);

    const storyOptions: StoryOptions = {
      language: options.language,
      duration: requestedDuration,
      style: options.storyStyle || 'professional',
    };

    const story = await this.storyteller.generateStory(listing, storyOptions);

    this.logger.log(`Story generated: ${story.wordCount} words`);
    this.logger.log(`Story generation took ${Date.now() - storyStartedAt}ms`);
    this.logger.log(`[DURATION DEBUG] Story: requestedDuration=${requestedDuration}s, wordCount=${story.wordCount}, estimatedDuration=${story.estimatedDuration}s, model=${story.usage?.model || 'unknown'}`);
    
    // Warn if story seems too short for requested duration
    const expectedMinWords = Math.round((requestedDuration / 60) * 100); // ~100 WPM minimum
    if (story.wordCount < expectedMinWords) {
      this.logger.warn(`[DURATION WARNING] Story may be too short: ${story.wordCount} words for ${requestedDuration}s video (expected min: ${expectedMinWords} words)`);
    }

    if (onProgress) {
      onProgress({ stage: 'story', progress: 25, message: 'Narration script complete' });
    }

    return {
      script: story.script,
      usage: story.usage,
      wordCount: story.wordCount
    };
  }

  /**
   * Step 2 (Render-service path): Generate TTS audio + subtitles without rendering video.
   */
  async generateAudioAndSubtitles(
    listing: ScrapedListing,
    script: string,
    options: VideoGenerationOptions,
    onProgress?: (progress: VideoGenerationProgress) => void
  ): Promise<AudioSubtitlesResult> {
    this.logger.log(
      `Generating audio + subtitles: ${listing.title} (${options.language}, ${options.duration}s)`
    );

    const reportProgress = (
      stage: VideoGenerationProgress['stage'],
      progress: number,
      message: string
    ) => {
      if (onProgress) {
        onProgress({ stage, progress, message });
      }
    };

    const startHeartbeat = (
      stage: VideoGenerationProgress['stage'],
      baseProgress: number,
      message: string,
      intervalMs: number = 15000,
    ) => {
      if (!onProgress) return () => undefined;
      const startedAt = Date.now();
      const timer = setInterval(() => {
        const elapsedSeconds = Math.round((Date.now() - startedAt) / 1000);
        onProgress({
          stage,
          progress: baseProgress,
          message: `${message} (elapsed ${elapsedSeconds}s)`,
        });
      }, intervalMs);
      return () => clearInterval(timer);
    };

    const usage: Record<string, any> = {};
    const costBreakdown: Record<string, number> = {};
    let totalCostUsd = 0;

    const addCost = (key: string, amount?: number) => {
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return;
      costBreakdown[key] = Number(amount.toFixed(6));
      totalCostUsd += amount;
    };

    const getCostRate = (key: string) => {
      const raw = this.config.get<string>(key);
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : 0;
    };

    // Step 2: Generate TTS audio
    reportProgress('tts', 30, 'Generating voice narration...');
    const ttsStartedAt = Date.now();
    const stopTtsHeartbeat = startHeartbeat('tts', 35, 'Generating voice narration');

    const ttsOptions: TTSOptions = {
      language: options.language,
      stability: 0.5,
      similarityBoost: 0.75,
      voiceId: options.voiceId,
    };

    const ttsResult = await this.tts.generateSpeech(script, ttsOptions);
    usage.tts = {
      provider: ttsResult.provider,
      durationMs: ttsResult.durationMs,
      charCount: ttsResult.charCount,
      durationSeconds: ttsResult.duration,
    };

    if (ttsResult.provider === 'elevenlabs') {
      const rate = getCostRate('COST_ELEVENLABS_PER_1K_CHARS_USD');
      addCost('elevenlabs_tts', (ttsResult.charCount / 1000) * rate);
    } else if (ttsResult.provider === 'google-cloud-tts') {
      const rate = getCostRate('COST_GOOGLE_TTS_PER_1M_CHARS_USD');
      addCost('google_tts', (ttsResult.charCount / 1_000_000) * rate);
    }

    stopTtsHeartbeat();
    this.logger.log(`TTS generated: ${ttsResult.audioPath}`);
    this.logger.log(`TTS generation took ${Date.now() - ttsStartedAt}ms`);
    reportProgress('tts', 50, 'Voice narration complete');

    // Step 3: Generate subtitles (needed to calculate finalDuration)
    reportProgress('subtitles', 55, 'Generating subtitles...');
    const subtitlesStartedAt = Date.now();

    const minImageSeconds = this.config.get<number>('jobs.minImageSeconds', 3);
    const coverSeconds = this.config.get<number>('jobs.coverSeconds', 2.5);
    const transitionSeconds = this.config.get<number>('jobs.transitionSeconds', 0.6);
    const useAllImages = this.config.get<boolean>('jobs.useAllImages', true);
    const maxImagesByConfig = this.config.get<number>('jobs.maxImages', 20);

    const rawImages = listing.images ?? [];
    const baseImages: Array<{ url: string }> = rawImages.map((img) =>
      typeof img === 'string' ? { url: img } : { url: img.url }
    );
    const baseMaxImages = useAllImages
      ? baseImages.length
      : Math.max(1, Math.min(maxImagesByConfig, baseImages.length));
    const mainImages = useAllImages
      ? baseImages
      : this.pickImagesEvenly(baseImages, baseMaxImages);

    if (mainImages.length === 0) {
      throw new Error('No images available for subtitle timing');
    }

    const coverImage = mainImages[0];
    const outroImage = mainImages[mainImages.length - 1];
    const imagesWithCovers = [coverImage, ...mainImages, outroImage];

    const requestedDuration = Math.max(options.duration, 30);
    const desiredDuration = Math.max(requestedDuration, ttsResult.duration);
    const baseImageDuration = Math.max(
      minImageSeconds,
      (desiredDuration - coverSeconds * 2) / Math.max(1, mainImages.length),
    );

    let imageDurations = [
      coverSeconds,
      ...Array(mainImages.length).fill(baseImageDuration),
      coverSeconds,
    ];

    const clampTransition = (value: number) => {
      const minSegment = Math.min(...imageDurations);
      return Math.max(0, Math.min(value, Math.max(0, minSegment - 0.1)));
    };

    const safeTransition = clampTransition(transitionSeconds);
    const transitionsTotal =
      safeTransition > 0 ? safeTransition * (imageDurations.length - 1) : 0;
    let totalDuration = imageDurations.reduce((sum, d) => sum + d, 0) - transitionsTotal;

    if (totalDuration < desiredDuration) {
      const extraPer = (desiredDuration - totalDuration) / imageDurations.length;
      imageDurations = imageDurations.map((d) => d + extraPer);
      totalDuration = desiredDuration;
    }

    const finalDuration = Math.max(desiredDuration, totalDuration);

    this.logger.log(`[DURATION DEBUG] Audio/Subtitles: requested=${options.duration}s -> tts.duration=${ttsResult.duration}s -> finalDuration=${finalDuration}s`);

    const subtitleResult = await this.subtitles.generateSubtitles(
      script,
      finalDuration
    );
    this.logger.log(`Subtitles generated: ${subtitleResult.entries.length} entries`);
    this.logger.log(`Subtitles generation took ${Date.now() - subtitlesStartedAt}ms`);

    reportProgress('subtitles', 65, 'Subtitles complete');

    return {
      audioPath: ttsResult.audioPath,
      subtitlesPath: subtitleResult.srtPath,
      durationSeconds: finalDuration,
      usage,
      cost: {
        currency: 'USD',
        totalUsd: Number(totalCostUsd.toFixed(6)),
        breakdown: costBreakdown,
      },
    };
  }

  /**
   * Step 2: Generate Video from Script
   */
  async generateVideoFromScript(
    listing: ScrapedListing,
    script: string,
    options: VideoGenerationOptions,
    onProgress?: (progress: VideoGenerationProgress) => void,
    previousUsage?: { storyUsage?: any }
  ): Promise<VideoGenerationResult> {
    this.logger.log(
      `Starting video generation from script: ${listing.title} (${options.language}, ${options.duration}s)`
    );

    const reportProgress = (
      stage: VideoGenerationProgress['stage'],
      progress: number,
      message: string
    ) => {
      if (onProgress) {
        onProgress({ stage, progress, message });
      }
    };

    const startHeartbeat = (
      stage: VideoGenerationProgress['stage'],
      baseProgress: number,
      message: string,
      intervalMs: number = 15000,
    ) => {
      if (!onProgress) return () => undefined;
      const startedAt = Date.now();
      const timer = setInterval(() => {
        const elapsedSeconds = Math.round((Date.now() - startedAt) / 1000);
        onProgress({
          stage,
          progress: baseProgress,
          message: `${message} (elapsed ${elapsedSeconds}s)`,
        });
      }, intervalMs);
      return () => clearInterval(timer);
    };

    let cleanupMusic = async () => undefined;
    let cleanupAvatar = async () => undefined;
    // Initialize usage with previous steps if provided
    const usage: Record<string, any> = {};
    if (previousUsage?.storyUsage) {
      usage.story = previousUsage.storyUsage;
    }

    const costBreakdown: Record<string, number> = {};
    let totalCostUsd = 0;

    const addCost = (key: string, amount?: number) => {
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return;
      costBreakdown[key] = Number(amount.toFixed(6));
      totalCostUsd += amount;
    };

    // Add cost from previous steps if we can calculate it (or pass it in)
    // For now, we assume caller handles accumulating costs if they are splitting steps,
    // OR we recalculate here if usage is provided.
    const getCostRate = (key: string) => {
      const raw = this.config.get<string>(key);
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : 0;
    };

    if (usage.story?.totalTokens) {
      const rate = getCostRate('COST_OPENROUTER_PER_1K_TOKENS_USD');
      addCost('openrouter_story', (usage.story.totalTokens / 1000) * rate);
    }

    try {
      // Step 0: Generate Intro Card (Parallel with other tasks)
      const introStartedAt = Date.now();
      // Only report if we are starting fresh from this method
      reportProgress('story', 26, 'Generating intro card...');

      const introPromise = this.ffmpeg.generateIntro({
        price: listing.price ? `€${listing.price}` : undefined,
        city: listing.city,
        status: listing.priceType === 'rent' ? 'Te Huur' : 'Te Koop',
        bedrooms: listing.bedrooms,
        energy: listing.energyRating,
      }, 3, options.style); // 3 seconds intro

      // Step 2: Generate TTS audio
      reportProgress('tts', 30, 'Generating voice narration...');
      const ttsStartedAt = Date.now();
      const stopTtsHeartbeat = startHeartbeat('tts', 35, 'Generating voice narration');

      const ttsOptions: TTSOptions = {
        language: options.language,
        stability: 0.5,
        similarityBoost: 0.75,
        voiceId: options.voiceId,
      };

      const ttsResult = await this.tts.generateSpeech(script, ttsOptions);
      usage.tts = {
        provider: ttsResult.provider,
        durationMs: ttsResult.durationMs,
        charCount: ttsResult.charCount,
        durationSeconds: ttsResult.duration,
      };

      if (ttsResult.provider === 'elevenlabs') {
        const rate = getCostRate('COST_ELEVENLABS_PER_1K_CHARS_USD');
        addCost('elevenlabs_tts', (ttsResult.charCount / 1000) * rate);
      } else if (ttsResult.provider === 'google-cloud-tts') {
        const rate = getCostRate('COST_GOOGLE_TTS_PER_1M_CHARS_USD');
        addCost('google_tts', (ttsResult.charCount / 1_000_000) * rate);
      }
      stopTtsHeartbeat();
      this.logger.log(`TTS generated: ${ttsResult.audioPath}`);
      this.logger.log(`TTS generation took ${Date.now() - ttsStartedAt}ms`);
      this.logger.log(`[DURATION DEBUG] TTS provider: ${ttsResult.provider}, charCount: ${ttsResult.charCount}, actualDuration: ${ttsResult.duration}s`);

      reportProgress('tts', 50, 'Voice narration complete');

      // Step 3: Generate subtitles (needed to calculate finalDuration)
      reportProgress('subtitles', 55, 'Generating subtitles...');
      const subtitlesStartedAt = Date.now();

      const minImageSeconds = this.config.get<number>('jobs.minImageSeconds', 3);
      const coverSeconds = this.config.get<number>('jobs.coverSeconds', 2.5);
      const transitionSeconds = this.config.get<number>('jobs.transitionSeconds', 0.6);
      const fadeSeconds = this.config.get<number>('jobs.fadeSeconds', 0.6);
      const useAllImages = this.config.get<boolean>('jobs.useAllImages', true);
      const maxImagesByConfig = this.config.get<number>('jobs.maxImages', 20);

      const rawImages = listing.images ?? [];
      // Normalize images to { url: string } format
      const baseImages: Array<{ url: string }> = rawImages.map((img) =>
        typeof img === 'string' ? { url: img } : { url: img.url }
      );
      const baseMaxImages = useAllImages
        ? baseImages.length
        : Math.max(1, Math.min(maxImagesByConfig, baseImages.length));
      const mainImages = useAllImages
        ? baseImages
        : this.pickImagesEvenly(baseImages, baseMaxImages);

      if (mainImages.length === 0) {
        throw new Error('No images available for video generation');
      }

      const coverImage = mainImages[0];
      const outroImage = mainImages[mainImages.length - 1];
      const imagesWithCovers = [coverImage, ...mainImages, outroImage];

      const requestedDuration = Math.max(options.duration, 30); // Ensure min duration
      const desiredDuration = Math.max(requestedDuration, ttsResult.duration);
      const baseImageDuration = Math.max(
        minImageSeconds,
        (desiredDuration - coverSeconds * 2) / Math.max(1, mainImages.length),
      );

      let imageDurations = [
        coverSeconds,
        ...Array(mainImages.length).fill(baseImageDuration),
        coverSeconds,
      ];

      const clampTransition = (value: number) => {
        const minSegment = Math.min(...imageDurations);
        return Math.max(0, Math.min(value, Math.max(0, minSegment - 0.1)));
      };

      const safeTransition = clampTransition(transitionSeconds);
      const transitionsTotal =
        safeTransition > 0 ? safeTransition * (imageDurations.length - 1) : 0;
      let totalDuration = imageDurations.reduce((sum, d) => sum + d, 0) - transitionsTotal;

      if (totalDuration < desiredDuration) {
        const extraPer = (desiredDuration - totalDuration) / imageDurations.length;
        imageDurations = imageDurations.map((d) => d + extraPer);
        totalDuration = desiredDuration;
      }

      const finalDuration = Math.max(desiredDuration, totalDuration);

      // Comprehensive duration debugging
      this.logger.log(`[DURATION DEBUG] Flow: requestedDuration=${options.duration}s -> minAdjusted=${requestedDuration}s -> tts.duration=${ttsResult.duration}s -> desiredDuration=${desiredDuration}s -> totalImageDuration=${totalDuration}s -> finalDuration=${finalDuration}s`);
      this.logger.log(`[DURATION DEBUG] Image timing: ${mainImages.length} images, baseImageDuration=${baseImageDuration.toFixed(2)}s, transitionSeconds=${safeTransition}s, coverSeconds=${coverSeconds}s`);

      const subtitleResult = await this.subtitles.generateSubtitles(
        script,
        finalDuration
      );
      this.logger.log(`Subtitles generated: ${subtitleResult.entries.length} entries`);
      this.logger.log(`Subtitles generation took ${Date.now() - subtitlesStartedAt}ms`);

      reportProgress('subtitles', 65, 'Subtitles complete');

      // Step 4: Generate avatar video (if enabled) - after finalDuration is calculated
      let avatarVideoPath: string | undefined;
      let avatarVideoDuration: number | undefined;

      const avatarConfigUsed = options.avatarConfig;
      if (avatarConfigUsed?.enabled) {
        const imageUrl = avatarConfigUsed.customAvatarImage;
        const klingDuration = Math.min(10, Math.max(5, Math.round(finalDuration / 9)));
        this.logger.log(`[DURATION DEBUG] Avatar: provider=${avatarConfigUsed.provider || 'auto'}, finalDuration=${finalDuration}s, klingDuration=${klingDuration}s, hasCustomImage=${!!imageUrl}`);

        // HeyGen provider - uses pre-built avatars with script
        if (avatarConfigUsed.provider === 'heygen') {
          if (!this.heygen.isAvailable()) {
            this.logger.warn('HeyGen avatar requested but service is not available');
          } else {
            reportProgress('avatar', 65, 'Generating avatar video (HeyGen)...');
            const avatarStartedAt = Date.now();
            const stopAvatarHeartbeat = startHeartbeat('avatar', 68, 'Generating avatar video (HeyGen)');
            try {
              // HeyGen generates its own voice from script, so we pass the script
              const heygenResult = await this.withTimeout(
                this.heygen.generateAvatarVideo({
                  script: script,
                  language: options.language,
                  avatarConfig: {
                    avatarId: avatarConfigUsed.avatarId || 'default',
                    voiceId: avatarConfigUsed.voiceId,
                    position: avatarConfigUsed.position === 'left' ? 'left' : 'right',
                    scale: avatarConfigUsed.scale,
                    backgroundType: avatarConfigUsed.backgroundType || 'transparent',
                    backgroundUrl: avatarConfigUsed.backgroundPath,
                  },
                  aspectRatio: this.getAspectRatioForStyle(options.style),
                }),
                this.avatarTimeoutMs * 3, // HeyGen takes longer (polling)
                'HeyGen avatar'
              );

              avatarVideoPath = heygenResult.videoPath;
              avatarVideoDuration = heygenResult.duration;
              cleanupAvatar = async () => {
                if (avatarVideoPath) await this.heygen.cleanupVideo(avatarVideoPath);
              };
              stopAvatarHeartbeat();
              usage.avatar = {
                provider: 'heygen',
                durationMs: Date.now() - avatarStartedAt,
                durationSeconds: avatarVideoDuration,
              };
              const rate = getCostRate('COST_HEYGEN_AVATAR_PER_MIN_USD');
              addCost('heygen_avatar', ((avatarVideoDuration || 0) / 60) * rate);
              this.logger.log(`HeyGen avatar video generated: ${avatarVideoPath} (${Date.now() - avatarStartedAt}ms)`);
              reportProgress('avatar', 70, 'Avatar video complete');
            } catch (heygenError: any) {
              stopAvatarHeartbeat();
              this.logger.warn(`HeyGen avatar generation failed: ${heygenError?.message || heygenError}`);
              avatarVideoPath = undefined;
            }
          }
        }

        if (!avatarVideoPath && avatarConfigUsed.provider === 'replicate') {
          reportProgress('avatar', 65, 'Generating avatar video (Replicate)...');
          const avatarStartedAt = Date.now();
          const stopAvatarHeartbeat = startHeartbeat('avatar', 68, 'Generating avatar video (Replicate)');
          try {
            if (ttsResult.duration > 60) {
              throw new Error('Replicate avatar supports up to 60 seconds of audio; reduce duration or use another provider');
            }
            let replicateImage = imageUrl;
            if (!replicateImage) {
              reportProgress('avatar', 66, 'Generating avatar image (Replicate Nano Banana)...');
              replicateImage = await this.generateReplicateAvatarImage(listing, script);
            }

            const avatarOutput = await this.withTimeout(
              this.generateReplicateAvatar({
                image: replicateImage,
                audioPath: ttsResult.audioPath,
              }),
              this.avatarTimeoutMs,
              'Replicate avatar',
            );

            const resolved = await this.ffmpeg.resolveVideoInput(avatarOutput.videoUrl);
            avatarVideoPath = resolved.path;
            avatarVideoDuration = finalDuration;
            cleanupAvatar = resolved.cleanup;
            stopAvatarHeartbeat();
            usage.avatar = {
              provider: 'replicate',
              durationMs: Date.now() - avatarStartedAt,
              durationSeconds: avatarVideoDuration,
            };
            const rate = getCostRate('COST_REPLICATE_AVATAR_PER_MIN_USD');
            addCost('replicate_avatar', ((avatarVideoDuration || 0) / 60) * rate);
            this.logger.log(`Replicate avatar video generated: ${avatarVideoPath}`);
            reportProgress('avatar', 70, 'Avatar video complete');
          } catch (repError: any) {
            stopAvatarHeartbeat();
            this.logger.warn(`Replicate avatar generation failed: ${repError?.message || repError}`);
            avatarVideoPath = undefined;
          }
        }

        if (this.falAi.isAvailable() && imageUrl) {
          reportProgress('avatar', 65, 'Generating avatar video (Fal.ai)...');
          const avatarStartedAt = Date.now();
          const stopAvatarHeartbeat = startHeartbeat('avatar', 68, 'Generating avatar video (Fal.ai)');
          try {
            const falStartedAt = Date.now();
            const falPrompt = `A realistic talking presenter narrating a real estate listing.`;
            const falResult = await this.withTimeout(
              this.falAi.generateAvatarVideo({
                imageUrl,
                prompt: falPrompt,
                text: script.slice(0, 800),
                audioPath: ttsResult.audioPath,
                onProgress: (msg) => reportProgress('avatar', 65, msg),
              }),
              this.avatarTimeoutMs,
              'Fal.ai avatar'
            );
            const resolved = await this.ffmpeg.resolveVideoInput(falResult.videoUrl);
            avatarVideoPath = resolved.path;
            avatarVideoDuration = finalDuration;
            cleanupAvatar = resolved.cleanup;
            stopAvatarHeartbeat();
            usage.avatar = {
              provider: 'fal.ai',
              durationMs: Date.now() - falStartedAt,
              durationSeconds: avatarVideoDuration,
            };
            const rate = getCostRate('COST_FAL_AVATAR_PER_MIN_USD');
            addCost('fal_avatar', ((avatarVideoDuration || 0) / 60) * rate);
            this.logger.log(`Fal.ai avatar video generated: ${avatarVideoPath}`);
            this.logger.log(`Avatar generation took ${Date.now() - avatarStartedAt}ms`);
            reportProgress('avatar', 70, 'Avatar video complete');
          } catch (falError: any) {
            stopAvatarHeartbeat();
            this.logger.warn(`Fal.ai avatar generation failed: ${falError?.message || falError}`);
            avatarVideoPath = undefined;
          }
        } else if (!imageUrl && avatarConfigUsed.provider === 'falai') {
          this.logger.warn('Fal.ai avatar skipped: custom avatar image missing');
        }

        if (!avatarVideoPath && this.higgsfield.isAvailable()) {
          reportProgress('avatar', 65, 'Generating avatar video (Higgsfield)...');
          const avatarStartedAt = Date.now();
          const stopAvatarHeartbeat = startHeartbeat('avatar', 68, 'Generating avatar video (Higgsfield)');

          try {
            const higgsStartedAt = Date.now();
            const avatarResult = await this.withTimeout(
              this.higgsfield.generateAvatarVideo({
                script: script,
                language: options.language,
                avatarConfig: {
                  avatarId: avatarConfigUsed.avatarId,
                  customAvatarImage: avatarConfigUsed.customAvatarImage,
                  position: avatarConfigUsed.position,
                  scale: avatarConfigUsed.scale,
                },
                duration: finalDuration,
              }),
              this.avatarTimeoutMs,
              'Higgsfield avatar'
            );

            avatarVideoPath = avatarResult.videoPath;
            avatarVideoDuration = avatarResult.duration;
            cleanupAvatar = async () => {
              if (avatarVideoPath) await this.higgsfield.cleanupVideo(avatarVideoPath);
            };
            stopAvatarHeartbeat();
            usage.avatar = {
              provider: 'higgsfield',
              durationMs: Date.now() - higgsStartedAt,
              durationSeconds: avatarVideoDuration,
            };
            const rate = getCostRate('COST_HIGGSFIELD_AVATAR_PER_MIN_USD');
            addCost('higgsfield_avatar', ((avatarVideoDuration || 0) / 60) * rate);
            this.logger.log(`Higgsfield avatar video generated: ${avatarVideoPath}`);
            this.logger.log(`Avatar generation took ${Date.now() - avatarStartedAt}ms`);
            reportProgress('avatar', 70, 'Avatar video complete');
          } catch (error: any) {
            stopAvatarHeartbeat();
            this.logger.warn(`Higgsfield avatar generation failed: ${error.message}`);
            avatarVideoPath = undefined;
          }
        }

        if (!avatarVideoPath) {
          if (this.klingAi.isAvailable() && imageUrl) {
            try {
              const prompt = `A realistic talking presenter narrating a real estate listing. Script: ${script.slice(0, 400)}`;
              const klingStartedAt = Date.now();
              const klingResult = await this.withTimeout(
                this.klingAi.generateImageToVideo({
                  imageUrl,
                  prompt,
                  duration: klingDuration,
                }),
                this.avatarTimeoutMs,
                'KlingAI avatar'
              );
              const resolved = await this.ffmpeg.resolveVideoInput(klingResult.videoUrl);
              avatarVideoPath = resolved.path;
              avatarVideoDuration = finalDuration;
              cleanupAvatar = resolved.cleanup;
              usage.avatar = {
                provider: 'klingai',
                durationMs: Date.now() - klingStartedAt,
                durationSeconds: avatarVideoDuration,
              };
              const rate = getCostRate('COST_KLING_AVATAR_PER_MIN_USD');
              addCost('klingai_avatar', ((avatarVideoDuration || 0) / 60) * rate);
              this.logger.log(`KlingAI avatar video generated: ${avatarVideoPath}`);
              reportProgress('avatar', 70, 'Avatar video complete');
            } catch (klingError: any) {
              this.logger.warn(`KlingAI fallback failed: ${klingError?.message || klingError}`);
              avatarVideoPath = undefined;
            }
          }
        }

        // All avatar providers failed - log warning and continue without avatar
        if (!avatarVideoPath && avatarConfigUsed?.enabled) {
          this.logger.warn(
            'All avatar providers failed. Continuing video generation without avatar overlay.'
          );
          reportProgress('avatar', 70, 'Avatar generation skipped - continuing without avatar');
        }
      }

      const images = imagesWithCovers.map((img) => typeof img === 'string' ? img : img.url);

      // Resolve background music (optional)
      const selectedMusic = options.musicId
        ? this.music.getTrackById(options.musicId)
        : undefined;
      if (options.musicId && !selectedMusic) {
        this.logger.warn(`Music track not found: ${options.musicId}`);
      }

      let musicPath: string | undefined;
      if (selectedMusic?.url) {
        try {
          const resolved = await this.ffmpeg.resolveAudioInput(selectedMusic.url);
          musicPath = resolved.path;
          cleanupMusic = resolved.cleanup;
          usage.music = {
            trackId: selectedMusic.id,
            title: selectedMusic.title,
            artist: selectedMusic.artist,
          };
          this.logger.log(`Music track resolved: ${selectedMusic.title}`);
        } catch (error) {
          this.logger.warn(`Failed to resolve music track (${selectedMusic.title}): ${error}`);
        }
      }

      // Step 5: Render video
      reportProgress('render', 70, 'Rendering video...');
      const renderStartedAt = Date.now();
      const stopRenderHeartbeat = startHeartbeat('render', 75, 'Rendering video');

      const styleSpec = {
        reels: { width: 1080, height: 1920, fps: 30 },
        landscape: { width: 1920, height: 1080, fps: 30 },
        square: { width: 1080, height: 1080, fps: 30 },
      } as const;

      let videoResult: VideoResult;
      // Note: Remotion renderer has been removed. All rendering is now done via FFmpeg.
      // The render-service handles Remotion rendering in an isolated environment.
      // This service only uses FFmpeg for local video generation.
      videoResult = await this.ffmpeg.generateVideo({
          images,
          audioPath: ttsResult.audioPath,
          musicPath,
          musicVolume: options.musicVolume,
          subtitlesPath: subtitleResult.srtPath,
          duration: finalDuration,
          style: options.style,
          motionProfile: options.motionProfile,
          imageDurations,
          transitionSeconds: safeTransition,
          fadeSeconds,
          avatarVideoPath,
          avatarConfig: avatarVideoPath && options.avatarConfig ? {
            position: options.avatarConfig.position,
            scale: options.avatarConfig.scale,
          } : undefined,
          metadata: {
            price: listing.price ? `${listing.price} €` : undefined,
            city: listing.city,
            specs: [
              listing.bedrooms ? `${listing.bedrooms} Bed` : null,
              listing.bathrooms ? `${listing.bathrooms} Bath` : null,
              listing.livingArea ? `${listing.livingArea}m²` : null,
            ].filter(Boolean).join(' | '),
          },
          onProgress: (progress) => {
            if (!progress?.percent && progress?.percent !== 0) return;
            const mapped = Math.min(92, 70 + (progress.percent / 100) * 22);
            reportProgress('render', Math.round(mapped), `Rendering video... ${Math.round(progress.percent)}%`);
          },
        });
      stopRenderHeartbeat();
      this.logger.log(`Render step took ${Date.now() - renderStartedAt}ms`);
      usage.render = {
        durationMs: Date.now() - renderStartedAt,
        width: videoResult.width,
        height: videoResult.height,
      };

      this.logger.log(`Secondary video rendered: ${videoResult.videoPath}`);

      // Wait for intro generation
      const introPath = await introPromise;
      this.logger.log(`Intro generated: ${introPath}`);
      this.logger.log(`Intro generation took ${Date.now() - introStartedAt}ms`);

      // Concatenate Intro + Main Video
      reportProgress('render', 90, 'Finalizing video...');
      const finalizeStartedAt = Date.now();
      const finalVideoPath = path.join(this.getVideoTempDir(), `final_${Date.now()}.mp4`);

      // Simply use the main video with audio, intro is optional
      // If intro exists, try to concat, otherwise skip intro
      try {
        await this.ffmpeg.concatVideos([introPath, videoResult.videoPath], finalVideoPath);
        this.logger.log(`Final video created with intro: ${finalVideoPath}`);
      } catch (concatError) {
        this.logger.warn(`Concat failed, using main video only: ${concatError.message}`);
        // Fallback: just use the main video (with audio already included)
        await fs.promises.copyFile(videoResult.videoPath, finalVideoPath);
        this.logger.log(`Final video created (main video only): ${finalVideoPath}`);
      }
      this.logger.log(`Finalize step took ${Date.now() - finalizeStartedAt}ms`);

      // Cleanup intermediate video artifacts (avoid leaving large mp4s in tmp/videos)
      // Best-effort: failures shouldn't break the job.
      try {
        if (fs.existsSync(introPath)) await fs.promises.unlink(introPath);
        if (fs.existsSync(videoResult.videoPath)) await fs.promises.unlink(videoResult.videoPath);
        await cleanupAvatar();
      } catch (e) {
        this.logger.warn('Failed to cleanup intermediate video artifacts', e);
      }

      reportProgress('complete', 100, 'Video generation complete!');

      return {
        videoPath: finalVideoPath,
        duration: videoResult.duration + 3, // + intro duration
        storyScript: script,
        audioPath: ttsResult.audioPath,
        subtitlesPath: subtitleResult.srtPath,
        width: videoResult.width,
        height: videoResult.height,
        usage,
        cost: {
          currency: 'USD',
          totalUsd: Number(totalCostUsd.toFixed(6)),
          breakdown: costBreakdown,
        },
      };
    } catch (error) {
      this.logger.error('Video generation failed:', error);
      throw error;
    } finally {
      try {
        await cleanupMusic();
      } catch (e) {
        this.logger.warn('Failed to cleanup music track', e as any);
      }
    }
  }

  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    label: string
  ): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<T>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error(`${label} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }

  /**
   * Get aspect ratio for HeyGen based on video style
   */
  private getAspectRatioForStyle(style: 'reels' | 'landscape' | 'square'): '16:9' | '9:16' | '1:1' {
    switch (style) {
      case 'reels':
        return '9:16';
      case 'square':
        return '1:1';
      case 'landscape':
      default:
        return '16:9';
    }
  }

  /**
   * Get estimated generation time
   */
  estimateGenerationTime(options: VideoGenerationOptions): number {
    const minVideoSeconds = this.config.get<number>('jobs.minVideoSeconds', 30);
    const effectiveDuration = Math.max(options.duration, minVideoSeconds);
    // Rough estimates in seconds
    const storyGeneration = 10;
    const ttsGeneration = effectiveDuration * 1.5; // TTS takes about 1.5x real-time
    const subtitleGeneration = 5;
    const videoRendering = effectiveDuration * 2; // Rendering takes about 2x real-time

    return Math.ceil(
      storyGeneration + ttsGeneration + subtitleGeneration + videoRendering
    );
  }

  /**
   * Get available languages
   */
  getAvailableLanguages(): Array<{ code: string; name: string }> {
    return [
      { code: 'nl', name: 'Nederlands (Dutch)' },
      { code: 'fr', name: 'Français (French)' },
      { code: 'en', name: 'English' },
    ];
  }

  /**
   * Get available video styles
   */
  getAvailableStyles(): Array<{ code: string; name: string; description: string }> {
    return [
      {
        code: 'reels',
        name: 'Instagram Reels / TikTok',
        description: 'Vertical 9:16 format, optimized for mobile',
      },
      {
        code: 'landscape',
        name: 'YouTube / Website',
        description: 'Horizontal 16:9 format, standard HD',
      },
      {
        code: 'square',
        name: 'Instagram Feed',
        description: 'Square 1:1 format, ideal for feeds',
      },
    ];
  }

  private pickImagesEvenly(
    images: Array<{ url: string }>,
    maxImages: number
  ): Array<{ url: string }> {
    if (!Array.isArray(images) || images.length === 0) return [];
    if (images.length <= maxImages) return images;

    const picked: Array<{ url: string }> = [];
    const step = images.length / maxImages;
    for (let i = 0; i < maxImages; i++) {
      const index = Math.min(images.length - 1, Math.floor(i * step));
      picked.push(images[index]);
    }
    return picked;
  }

  private getVideoTempDir(): string {
    // Helper to get temp dir, assuming it's available or we construct it
    // Using process.cwd() logic similar to ffmpeg service if needed, or just let ffmpeg service handle paths
    // For now, reusing the path logic implicitly via ffmpeg service output paths
    const path = require('path');
    return path.join(process.cwd(), 'tmp', 'videos');
  }
}
