/**
 * Effects Engine Service
 * Applies camera effects to images using AI motion (fal.ai Kling) or render-time effects (Ken Burns)
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FalAiService } from '../falai/falai.service';
import { ReplicateService, type ReplicateModel } from '../ai/replicate.service';
import {
  CameraEffect,
  EffectsMode,
  VideoOrientation,
} from '@dakdak/shared';
import {
  CAMERA_EFFECTS,
  getKenBurnsConfig,
  getAIMotionPrompt,
  KenBurnsConfig,
  CameraEffectConfig,
  getCameraEffectsList,
} from './effects.constants';

export interface ProcessedImage {
  originalUrl: string;
  processedUrl?: string; // Video URL if AI motion applied
  effect: CameraEffect;
  kenBurnsConfig: KenBurnsConfig;
  isVideo: boolean;
  duration?: number;
}

export interface EffectsProcessingOptions {
  images: { url: string; index: number }[];
  defaultEffect: CameraEffect;
  effectsMode: EffectsMode;
  perImageEffects?: { imageIndex: number; effect: CameraEffect }[];
  orientation: VideoOrientation;
  duration: number; // Target duration per image in seconds
  aiMotionPrompt?: string;
}

export interface EffectsProcessingResult {
  processedImages: ProcessedImage[];
  totalDuration: number;
  aiMotionUsed: boolean;
  errors: { imageIndex: number; error: string }[];
}

@Injectable()
export class EffectsEngineService {
  private readonly logger = new Logger(EffectsEngineService.name);
  private readonly aiMotionEnabled: boolean;
  private readonly defaultMode: EffectsMode;
  private readonly aiMotionProvider: 'falai' | 'replicate';
  private readonly replicateVeoModel: string;
  private readonly replicateVeoFastModel: string;

  constructor(
    private readonly config: ConfigService,
    private readonly falaiService: FalAiService,
    private readonly replicate: ReplicateService,
  ) {
    this.aiMotionEnabled = this.config.get<boolean>('EFFECTS_AI_MOTION_ENABLED') !== false;
    this.defaultMode = (this.config.get<string>('EFFECTS_DEFAULT_MODE') as EffectsMode) || 'both';
    this.aiMotionProvider = (this.config.get<string>('EFFECTS_AI_PROVIDER') as 'falai' | 'replicate') || 'falai';
    this.replicateVeoModel = this.config.get<string>('REPLICATE_VEO_MODEL') || 'google/veo-3.1';
    this.replicateVeoFastModel = this.config.get<string>('REPLICATE_VEO_FAST_MODEL') || 'google/veo-3.1-fast';

    this.logger.log(`Effects Engine initialized (AI Motion: ${this.aiMotionEnabled})`);
  }

  /**
   * Get all available camera effects
   */
  getAvailableEffects(): CameraEffectConfig[] {
    return getCameraEffectsList();
  }

  /**
   * Get Ken Burns configuration for an effect
   */
  getKenBurnsParams(effect: CameraEffect): KenBurnsConfig {
    return getKenBurnsConfig(effect);
  }

  /**
   * Get effect configuration by ID
   */
  getEffectConfig(effect: CameraEffect): CameraEffectConfig {
    return CAMERA_EFFECTS[effect] || CAMERA_EFFECTS.none;
  }

  /**
   * Process images with effects
   * Based on effectsMode, applies AI motion, Ken Burns, or both
   */
  async processImages(options: EffectsProcessingOptions): Promise<EffectsProcessingResult> {
    const { images, defaultEffect, effectsMode, perImageEffects, orientation, duration } = options;

    const processedImages: ProcessedImage[] = [];
    const errors: { imageIndex: number; error: string }[] = [];
    let aiMotionUsed = false;

    this.logger.log(
      `Processing ${images.length} images with effects mode: ${effectsMode}, default: ${defaultEffect}`,
    );

    // Create a map of per-image effects
    const effectsMap = new Map<number, CameraEffect>();
    if (perImageEffects) {
      for (const { imageIndex, effect } of perImageEffects) {
        effectsMap.set(imageIndex, effect);
      }
    }

    // Process each image
    for (const { url, index } of images) {
      const effect = effectsMap.get(index) || defaultEffect;
      const kenBurnsConfig = this.getKenBurnsParams(effect);

      try {
        if (effectsMode === 'ai_motion' || effectsMode === 'both') {
          // Try AI motion first
          if (this.aiMotionEnabled && effect !== 'none') {
            try {
              const aiResult = await this.applyAIMotionEffect(url, effect, duration, orientation);
              if (aiResult) {
                processedImages.push({
                  originalUrl: url,
                  processedUrl: aiResult.videoUrl,
                  effect,
                  kenBurnsConfig,
                  isVideo: true,
                  duration: aiResult.duration,
                });
                aiMotionUsed = true;
                continue;
              }
            } catch (aiError: any) {
              this.logger.warn(`AI motion failed for image ${index}: ${aiError.message}`);
              // Fall through to Ken Burns
            }
          }
        }

        // Use Ken Burns (render-time) effect
        processedImages.push({
          originalUrl: url,
          effect,
          kenBurnsConfig,
          isVideo: false,
          duration,
        });
      } catch (error: any) {
        this.logger.error(`Error processing image ${index}: ${error.message}`);
        errors.push({ imageIndex: index, error: error.message });

        // Add with no effect on error
        processedImages.push({
          originalUrl: url,
          effect: 'none',
          kenBurnsConfig: getKenBurnsConfig('none'),
          isVideo: false,
          duration,
        });
      }
    }

    const totalDuration = processedImages.reduce((sum, img) => sum + (img.duration || duration), 0);

    return {
      processedImages,
      totalDuration,
      aiMotionUsed,
      errors,
    };
  }

  /**
   * Apply AI motion effect using fal.ai Kling
   */
  private async applyAIMotionEffect(
    imageUrl: string,
    effect: CameraEffect,
    duration: number,
    orientation: VideoOrientation,
  ): Promise<{ videoUrl: string; duration: number } | null> {
    const motionPrompt = getAIMotionPrompt(effect);
    const aspectRatio = this.getAspectRatio(orientation);

    this.logger.debug(`Applying AI motion: ${effect} to image`);

    try {
      if (this.aiMotionProvider === 'replicate') {
        const durationSec = this.normalizeVeoDuration(duration);
        const model = durationSec <= 5 ? this.replicateVeoFastModel : this.replicateVeoModel;
        const output = await this.replicate.run<unknown>(model as ReplicateModel, {
          image: imageUrl,
          prompt: motionPrompt,
          duration: durationSec,
          aspect_ratio: aspectRatio,
          resolution: '1080p',
          generate_audio: false,
        });

        return {
          videoUrl: this.replicate.unwrapOutputUrl(output),
          duration: durationSec,
        };
      }

      if (!this.falaiService) {
        this.logger.warn('FalAI service not available for AI motion');
        return null;
      }

      // Use fal.ai Kling for image-to-video with motion
      const result = await this.falaiService.generateImageToVideo({
        imageUrl,
        prompt: motionPrompt,
        duration: Math.min(duration, 5), // Kling max is usually 5-10 seconds
        aspectRatio,
      });

      return {
        videoUrl: result.videoUrl,
        duration: result.duration || duration,
      };
    } catch (error: any) {
      this.logger.warn(`AI motion effect failed: ${error.message}`);
      return null;
    }
  }

  private normalizeVeoDuration(duration: number): number {
    if (duration <= 4) return 4;
    if (duration <= 6) return 6;
    return 8;
  }

  /**
   * Get aspect ratio string for fal.ai
   */
  private getAspectRatio(orientation: VideoOrientation): '16:9' | '9:16' | '1:1' {
    switch (orientation) {
      case 'portrait':
        return '9:16';
      case 'square':
        return '1:1';
      case 'landscape':
      default:
        return '16:9';
    }
  }

  /**
   * Preview an effect on a single image (returns configuration, doesn't process)
   */
  previewEffect(
    effect: CameraEffect,
  ): { config: CameraEffectConfig; kenBurns: KenBurnsConfig; aiPrompt: string } {
    const config = this.getEffectConfig(effect);
    const kenBurns = this.getKenBurnsParams(effect);
    const aiPrompt = getAIMotionPrompt(effect);

    return { config, kenBurns, aiPrompt };
  }
}
