/**
 * Avatar Orchestrator Service
 * Manages multi-provider avatar generation with fallback chain
 * Providers: HeyGen, Higgsfield, fal.ai, KlingAI
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HeyGenService } from '../heygen/heygen.service';
import { HiggsfieldService, AvatarConfig, AvatarVideoResult } from '../higgsfield/higgsfield.service';
import { FalAiService } from '../falai/falai.service';
import { KlingAiService } from '../klingai/klingai.service';
import { AvatarProvider, EnhancedAvatarConfig, VideoLanguage } from '@dakdak/shared';

export interface AvatarGenerationOptions {
  script: string;
  language: VideoLanguage;
  audioUrl?: string;
  avatarConfig: EnhancedAvatarConfig;
  duration?: number; // Target duration in seconds for avatar video
  onProgress?: (message: string) => void;
}

export interface AvatarGenerationResult {
  videoPath: string;
  videoUrl?: string;
  duration: number;
  width: number;
  height: number;
  provider: AvatarProvider;
}

@Injectable()
export class AvatarOrchestratorService {
  private readonly logger = new Logger(AvatarOrchestratorService.name);
  private readonly providerOrder: AvatarProvider[];
  private readonly avatarTimeout: number;

  constructor(
    private readonly config: ConfigService,
    private readonly heygenService: HeyGenService,
    private readonly higgsfieldService: HiggsfieldService,
    private readonly falaiService: FalAiService,
    private readonly klingaiService: KlingAiService,
  ) {
    // Default provider order for fallback
    this.providerOrder = ['heygen', 'higgsfield', 'falai', 'klingai'];
    this.avatarTimeout = this.config.get<number>('AVATAR_TIMEOUT_MS') || 90000;

    this.logger.log('Avatar Orchestrator initialized');
  }

  /**
   * Generate avatar video using the specified provider with fallback
   */
  async generate(options: AvatarGenerationOptions): Promise<AvatarGenerationResult> {
    const { script, language, avatarConfig, onProgress } = options;
    const preferredProvider = avatarConfig.provider;

    this.logger.log(`Generating avatar video with provider: ${preferredProvider}`);

    // Build provider order with preferred first
    const providers = this.buildProviderOrder(preferredProvider);
    let lastError: Error | null = null;

    for (const provider of providers) {
      if (!this.isProviderAvailable(provider)) {
        this.logger.debug(`Provider ${provider} not available, skipping`);
        continue;
      }

      try {
        onProgress?.(`Generating avatar with ${provider}...`);
        const result = await this.generateWithProvider(provider, options);

        this.logger.log(`Avatar generated successfully with ${provider}`);
        return {
          ...result,
          provider,
        };
      } catch (error: any) {
        lastError = error;
        this.logger.warn(`Provider ${provider} failed: ${error.message}`);

        // Continue to next provider
        if (providers.indexOf(provider) < providers.length - 1) {
          onProgress?.(`${provider} failed, trying next provider...`);
        }
      }
    }

    throw new Error(`All avatar providers failed. Last error: ${lastError?.message}`);
  }

  /**
   * Check if a provider is available
   */
  isProviderAvailable(provider: AvatarProvider): boolean {
    switch (provider) {
      case 'heygen':
        return this.heygenService.isAvailable();
      case 'higgsfield':
        return this.higgsfieldService.isAvailable();
      case 'falai':
        return this.falaiService.isAvailable();
      case 'klingai':
        return this.klingaiService?.isAvailable?.() ?? false;
      default:
        return false;
    }
  }

  /**
   * Get list of available providers
   */
  getAvailableProviders(): AvatarProvider[] {
    return this.providerOrder.filter((p) => this.isProviderAvailable(p));
  }

  /**
   * Generate avatar using specific provider
   */
  private async generateWithProvider(
    provider: AvatarProvider,
    options: AvatarGenerationOptions,
  ): Promise<Omit<AvatarGenerationResult, 'provider'>> {
    const { script, language, audioUrl, avatarConfig, duration, onProgress } = options;
    const targetDuration = duration || 45; // Default to 45 seconds if not specified

    switch (provider) {
      case 'heygen':
        return this.generateWithHeyGen(script, language, avatarConfig, onProgress);

      case 'higgsfield':
        return this.generateWithHiggsfield(script, language, avatarConfig, onProgress);

      case 'falai':
        return this.generateWithFalAI(script, avatarConfig, targetDuration, onProgress);

      case 'klingai':
        return this.generateWithKlingAI(script, avatarConfig, targetDuration, onProgress);

      default:
        throw new Error(`Unknown provider: ${provider}`);
    }
  }

  /**
   * Generate with HeyGen
   */
  private async generateWithHeyGen(
    script: string,
    language: VideoLanguage,
    config: EnhancedAvatarConfig,
    onProgress?: (message: string) => void,
  ): Promise<Omit<AvatarGenerationResult, 'provider'>> {
    onProgress?.('HeyGen: Starting avatar generation...');

    const aspectRatio = this.getAspectRatio(config.position);

    const result = await this.heygenService.generateAvatarVideo({
      script,
      language: language as 'nl' | 'fr' | 'en',
      avatarConfig: {
        avatarId: config.avatarId || '',
        voiceId: config.voiceId,
        position: config.position === 'fullscreen' ? 'center' : config.position,
        backgroundType: config.backgroundType,
        backgroundUrl: config.backgroundPath,
      },
      aspectRatio,
    });

    return {
      videoPath: result.videoPath,
      videoUrl: result.videoUrl,
      duration: result.duration,
      width: result.width,
      height: result.height,
    };
  }

  /**
   * Generate with Higgsfield
   */
  private async generateWithHiggsfield(
    script: string,
    language: VideoLanguage,
    config: EnhancedAvatarConfig,
    onProgress?: (message: string) => void,
  ): Promise<Omit<AvatarGenerationResult, 'provider'>> {
    onProgress?.('Higgsfield: Starting avatar generation...');

    const higgsfieldConfig: AvatarConfig = {
      avatarId: config.avatarId,
      customAvatarImage: config.customAvatarImage,
      position: config.position === 'center' || config.position === 'fullscreen' ? 'right' : config.position,
      scale: config.scale,
    };

    const result = await this.higgsfieldService.generateAvatarVideo({
      script,
      language: language as 'nl' | 'fr' | 'en',
      avatarConfig: higgsfieldConfig,
    });

    return {
      videoPath: result.videoPath,
      duration: result.duration,
      width: result.width,
      height: result.height,
    };
  }

  /**
   * Generate with fal.ai
   */
  private async generateWithFalAI(
    script: string,
    config: EnhancedAvatarConfig,
    targetDuration: number,
    onProgress?: (message: string) => void,
  ): Promise<Omit<AvatarGenerationResult, 'provider'>> {
    onProgress?.('fal.ai: Starting avatar generation...');

    if (!config.customAvatarImage) {
      throw new Error('fal.ai requires a custom avatar image');
    }

    this.logger.log(`[AVATAR DEBUG] Fal.ai: targetDuration=${targetDuration}s, scriptLength=${script.length} chars`);

    const result = await this.falaiService.generateAvatarVideo({
      imageUrl: config.customAvatarImage,
      text: script,
      onProgress,
    });

    // fal.ai returns URL, need to download
    // Use target duration instead of estimation
    return {
      videoPath: '', // Will be downloaded by caller if needed
      videoUrl: result.videoUrl,
      duration: targetDuration, // Use target duration instead of estimating
      width: 1080,
      height: 1920,
    };
  }

  /**
   * Generate with KlingAI
   */
  private async generateWithKlingAI(
    script: string,
    config: EnhancedAvatarConfig,
    targetDuration: number,
    onProgress?: (message: string) => void,
  ): Promise<Omit<AvatarGenerationResult, 'provider'>> {
    onProgress?.('KlingAI: Starting avatar generation...');

    if (!config.customAvatarImage) {
      throw new Error('KlingAI requires a custom avatar image');
    }

    // KlingAI has limits on duration (typically 5-10 seconds per generation)
    // For longer videos, we should loop or use a different provider
    const klingMaxDuration = 10; // KlingAI max duration per generation
    const effectiveDuration = Math.min(klingMaxDuration, Math.max(5, targetDuration));
    
    this.logger.log(`[AVATAR DEBUG] KlingAI: targetDuration=${targetDuration}s, effectiveDuration=${effectiveDuration}s (capped to ${klingMaxDuration}s)`);

    // Use KlingAI image-to-video
    const result = await this.klingaiService.generateImageToVideo({
      imageUrl: config.customAvatarImage,
      prompt: `A person speaking: "${script.slice(0, 200)}..."`,
      duration: effectiveDuration,
    });

    return {
      videoPath: '',
      videoUrl: result.videoUrl,
      duration: result.duration || effectiveDuration,
      width: 1080,
      height: 1920,
    };
  }

  /**
   * Build provider order with preferred provider first
   */
  private buildProviderOrder(preferred: AvatarProvider): AvatarProvider[] {
    const order = [...this.providerOrder];
    const idx = order.indexOf(preferred);
    if (idx > 0) {
      order.splice(idx, 1);
      order.unshift(preferred);
    }
    return order;
  }

  /**
   * Get aspect ratio based on position
   */
  private getAspectRatio(position: string): '16:9' | '9:16' | '1:1' {
    if (position === 'fullscreen') {
      return '9:16'; // Portrait for fullscreen avatar
    }
    return '16:9'; // Landscape for side avatars
  }

  /**
   * Estimate duration from script
   */
  private estimateDuration(script: string): number {
    const words = script.split(/\s+/).length;
    const wordsPerMinute = 150;
    return Math.max(10, Math.ceil((words / wordsPerMinute) * 60));
  }
}
