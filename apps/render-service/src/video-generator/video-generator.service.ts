import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RemotionService } from './remotion.service';
import { FFmpegService } from './ffmpeg.service';
import * as path from 'path';
import { parseSRT, type SubtitleEntry } from '../utils/subtitles';

export interface VideoGeneratorOptions {
  language: 'nl' | 'fr' | 'en';
  style: 'reels' | 'landscape' | 'square';
  duration: number;
  storyStyle?: string;
  motionProfile?: 'classic' | 'modern';
  renderer?: 'ffmpeg' | 'remotion';
  voiceId?: string;
  musicId?: string;
  musicVolume?: number;
  audioUrl?: string;
  subtitlesUrl?: string;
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
}

export interface RenderResult {
  videoPath: string;
  videoKey?: string;
  duration: number;
  metadata: {
    width: number;
    height: number;
    format?: string;
  };
  renderTimeMs: number;
}

@Injectable()
export class VideoGeneratorService {
  private readonly logger = new Logger(VideoGeneratorService.name);
  private readonly tmpDir: string;

  constructor(
    private readonly config: ConfigService,
    private readonly remotion: RemotionService,
    private readonly ffmpeg: FFmpegService,
  ) {
    this.tmpDir = path.join(process.cwd(), 'tmp', 'videos');
  }

  async generateVideo(
    jobId: string,
    listing: any,
    options: VideoGeneratorOptions,
  ): Promise<RenderResult> {
    this.logger.log(
      `Generating video for: ${listing.title} ` +
      `(${options.renderer}, ${options.style}, ${options.duration}s) [Job: ${jobId}]`
    );

    const startTime = Date.now();

    // Get video specs for style
    const specs = this.getVideoSpecs(options.style);

    // Generate output path
    const outputPath = path.join(this.tmpDir, `video_${jobId}.mp4`);

    let result: RenderResult;

    // Default to Remotion renderer (FFmpeg is legacy fallback)
    const renderer = options.renderer ?? 'remotion';
    const needsAdvancedRender =
      Boolean(options.audioUrl) ||
      Boolean(options.subtitlesUrl) ||
      Boolean(options.avatarConfig?.enabled);
    const effectiveRenderer = renderer === 'ffmpeg' && needsAdvancedRender ? 'remotion' : renderer;

    if (effectiveRenderer === 'remotion') {
      const resolvedAvatar = this.resolveAvatarConfig(options.avatarConfig);
      if (options.avatarConfig?.enabled && !resolvedAvatar) {
        this.logger.warn(`Avatar enabled but no usable video path resolved (job=${listing.jobId || 'temp'})`);
      }

      // Preload assets before rendering (images and avatar video)
      // Normalize images to string URLs (Remotion expects string[], not object[])
      const rawImages = Array.isArray(listing.images) ? listing.images : [];
      const images: string[] = rawImages.map((img: any) => {
        if (typeof img === 'string') return img;
        if (typeof img === 'object' && img?.url) return img.url;
        return '';
      }).filter((url: string) => url.length > 0);

      await this.remotion.preloadAssets(listing, images);

      // Resolve music URL
      let musicUrl: string | undefined;
      const musicCatalog: Record<string, string> = {
        'mk-marketing-001': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
        'mk-marketing-002': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
        'mk-marketing-003': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
        'mk-marketing-004': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
        'mk-marketing-005': 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
      };

      if (options.musicId && musicCatalog[options.musicId]) {
        musicUrl = musicCatalog[options.musicId];
      } else if (options.musicVolume !== 0) {
        // Default music if enabled but no ID specified
        musicUrl = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3';
      }

      let subtitles: SubtitleEntry[] = [];
      if (options.subtitlesUrl) {
        try {
          const response = await fetch(options.subtitlesUrl);
          if (!response.ok) {
            throw new Error(`Subtitle fetch failed (${response.status})`);
          }
          const srtText = await response.text();
          subtitles = parseSRT(srtText);
          this.logger.log(`Parsed ${subtitles.length} subtitle entries`);
        } catch (error) {
          this.logger.warn(`Failed to load subtitles: ${(error as Error).message}`);
        }
      }

      // Render with Remotion
      const remotionResult = await this.remotion.renderVideo({
        composition: 'ListingVideo',
        inputProps: {
          images,
          title: listing.title,
          price: listing.price ? `€${listing.price}` : listing.price,
          address: listing.city || listing.address,
          features: Array.isArray(listing.features) ? listing.features : [],
          durationInSeconds: options.duration,
          width: specs.width,
          height: specs.height,
          fps: specs.fps,
          motionProfile: options.motionProfile || 'classic',
          avatarConfig: resolvedAvatar,
          music: musicUrl,
          musicVolume: options.musicVolume || 0.1,
          narrationAudioPath: options.audioUrl,
          subtitles,
        },
        outputPath,
        specs,
      });

      result = {
        videoPath: remotionResult.videoPath,
        duration: remotionResult.duration,
        metadata: {
          width: remotionResult.width,
          height: remotionResult.height,
          format: 'mp4',
        },
        renderTimeMs: Date.now() - startTime,
      };
    } else {
      // Render with FFmpeg (fallback)
      const ffmpegInput: any = {
        images: listing.images || [],
      };

      // Map avatarConfig to avatar for FFmpeg if enabled
      if (options.avatarConfig?.enabled && options.avatarConfig.avatarId) {
        ffmpegInput.avatar = {
          videoPath: options.avatarConfig.avatarId, // In real implementation, this would be the video path
          position: options.avatarConfig.position,
          scale: options.avatarConfig.scale,
        };
      }

      const ffmpegResult = await this.ffmpeg.generateVideo(
        ffmpegInput,
        {
          outputPath,
          ...specs,
          duration: options.duration,
        }
      );

      result = {
        videoPath: ffmpegResult.videoPath,
        duration: ffmpegResult.duration,
        metadata: {
          width: ffmpegResult.width,
          height: ffmpegResult.height,
          format: ffmpegResult.format,
        },
        renderTimeMs: Date.now() - startTime,
      };
    }

    this.logger.log(`Video generation complete in ${result.renderTimeMs}ms`);
    return result;
  }

  private resolveAvatarConfig(
    config?: VideoGeneratorOptions['avatarConfig']
  ): { videoPath: string; position: 'left' | 'right'; scale: number } | undefined {
    if (!config?.enabled) return undefined;

    const position = config.position || 'right';
    const scale = typeof config.scale === 'number' ? config.scale : 0.7;

    // Priority: videoUrl > avatarId (URL format) > customAvatarImage (URL format) > undefined
    // videoUrl is the pre-generated avatar video from backend pre-render phase
    const candidates = [config.videoUrl, config.avatarId, config.customAvatarImage];

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.length > 0) {
        const looksLikeUrl = candidate.startsWith('http://') || candidate.startsWith('https://');
        const looksLikeFile = candidate.startsWith('/') || candidate.startsWith('file://');
        const looksLikeVideo = /\.(mp4|mov|webm)(\?.*)?$/i.test(candidate);

        if (looksLikeUrl || looksLikeFile || looksLikeVideo) {
          this.logger.log(`Avatar video resolved: ${candidate.substring(0, 80)}...`);
          return { videoPath: candidate, position, scale };
        }
      }
    }

    this.logger.warn('Avatar enabled but no valid videoUrl, avatarId, or customAvatarImage provided');
    return undefined;
  }

  /**
   * Get video specifications for style
   */
  private getVideoSpecs(style: string): {
    width: number;
    height: number;
    fps: number;
    durationInFrames: number;
  } {
    const fps = 30;

    switch (style) {
      case 'reels':
        return {
          width: 720,
          height: 1280,
          fps,
          durationInFrames: 30 * fps, // 30 seconds default
        };
      case 'square':
        return {
          width: 720,
          height: 720,
          fps,
          durationInFrames: 30 * fps,
        };
      case 'landscape':
      default:
        return {
          width: 1280,
          height: 720,
          fps,
          durationInFrames: 30 * fps,
        };
    }
  }

  /**
   * Estimate generation time
   */
  estimateGenerationTime(options: VideoGeneratorOptions): number {
    // Rough estimate: 2x real-time for Remotion, 1x for FFmpeg
    const multiplier = options.renderer === 'remotion' ? 2 : 1;
    return options.duration * 1000 * multiplier;
  }
}
