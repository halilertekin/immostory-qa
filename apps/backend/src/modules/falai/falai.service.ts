import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { fal } from '@fal-ai/client';
import * as fs from 'fs';

/**
 * Fal AI Queue Timeout Error - distinct from other failures
 */
export class FalQueueTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FalQueueTimeoutError';
  }
}

export type FalAvatarOptions = {
  imageUrl: string;
  prompt?: string;
  text?: string;
  audioPath?: string;
  onProgress?: (message: string) => void;
};

export type FalAvatarResult = {
  videoUrl: string;
};

export type FalImageToVideoOptions = {
  imageUrl: string;
  prompt: string;
  duration?: number;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  onProgress?: (message: string) => void;
};

export type FalImageToVideoResult = {
  videoUrl: string;
  duration: number;
};

@Injectable()
export class FalAiService {
  private readonly logger = new Logger(FalAiService.name);
  private readonly enabled: boolean;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly voice: string;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('FAL_KEY') || '';
    this.enabled = this.config.get<boolean>('FAL_ENABLED') !== false;
    this.model = this.config.get<string>('FAL_AVATAR_MODEL') || 'fal-ai/ai-avatar/single-text';
    this.voice = this.config.get<string>('FAL_AVATAR_VOICE') || 'Bill';

    if (!this.apiKey) {
      this.logger.warn('FAL_KEY missing; Fal.ai disabled');
    } else {
      fal.config({ credentials: this.apiKey });
      this.logger.log('Fal.ai client initialized');
    }
  }

  isAvailable(): boolean {
    return this.enabled && !!this.apiKey;
  }

  private async uploadAudioIfNeeded(audioPath?: string): Promise<string | undefined> {
    if (!audioPath) return undefined;
    try {
      const fileBuffer = await fs.promises.readFile(audioPath);
      const blob = new Blob([fileBuffer]);
      const uploadResult = await (fal.storage.upload as any)(blob);
      if (typeof uploadResult === 'string') return uploadResult;
      return uploadResult?.url;
    } catch (error: any) {
      this.logger.warn(`Fal.ai audio upload failed: ${error?.message || error}`);
      return undefined;
    }
  }

  /**
   * Retry helper for Fal AI operations
   */
  private async retryWithBackoff<T>(
    fn: () => Promise<T>,
    context: string,
    maxRetries = 3,
    baseDelay = 2000
  ): Promise<T> {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        const isLastAttempt = attempt === maxRetries - 1;
        const isTimeout = error.message?.includes('timeout') || error.code === 'ETIMEDOUT';
        const isRateLimit = error.status === 429 || error.message?.includes('rate limit');

        // Retry on timeout and rate limit, fail on other errors
        if (!isTimeout && !isRateLimit) {
          this.logger.error(`${context} non-retryable error: ${error.message}`);
          throw error;
        }

        if (isLastAttempt) {
          this.logger.error(`${context} failed after ${maxRetries} attempts: ${error.message}`);
          throw new Error(`${context} failed: ${error.message} (after ${maxRetries} retries)`);
        }

        const delay = baseDelay * Math.pow(2, attempt);
        this.logger.warn(`${context} attempt ${attempt + 1} failed, retrying in ${delay}ms: ${error.message}`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    throw new Error(`${context}: Max retries exceeded`);
  }

  /**
   * Wrapper for fal.subscribe with timeout and better error handling
   */
  private async subscribeWithTimeout(
    model: string,
    input: any,
    onProgress?: (message: string) => void,
    timeoutMs = 600000 // 10 minutes default
  ): Promise<any> {
    const startTime = Date.now();
    let lastStatus = 'initializing';

    return Promise.race([
      fal.subscribe(model, {
        input,
        logs: true,
        onQueueUpdate: (update) => {
          lastStatus = update.status;

          let statusMsg = '';
          if (update.status === 'IN_PROGRESS') {
            const logs = update.logs?.map((l: any) => l.message).join(', ') || 'processing...';
            statusMsg = `Fal.ai: Processing... ${logs.slice(0, 50)}`;
            this.logger.log(`Fal.ai queue update: IN_PROGRESS - ${logs}`);
          } else if (update.status === 'IN_QUEUE') {
            const pos = (update as any).queue_position || 'unknown';
            statusMsg = `Fal.ai Queue: Position ${pos}`;
            this.logger.log(`Fal.ai queue update: IN_QUEUE - position: ${pos}`);
          } else if (update.status === 'COMPLETED') {
            statusMsg = 'Fal.ai: Completed';
            this.logger.log('Fal.ai queue update: COMPLETED');
          }

          if (statusMsg && onProgress) {
            onProgress(statusMsg);
          }
        },
      }),
      new Promise((_, reject) =>
        setTimeout(() => {
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
          reject(new FalQueueTimeoutError(
            `Fal.ai queue timeout after ${elapsed}s (last status: ${lastStatus}). ` +
            `Request may still be processing - check queue manually or try again later.`
          ));
        }, timeoutMs)
      ),
    ]);
  }

  async generateAvatarVideo(options: FalAvatarOptions): Promise<FalAvatarResult> {
    if (!this.isAvailable()) {
      throw new Error('Fal.ai is not available');
    }

    this.logger.log(`Fal.ai avatar generation starting with model: ${this.model}`);
    this.logger.log(`Image URL: ${options.imageUrl?.slice(0, 100)}...`);

    // Build input parameters according to fal.ai ai-avatar/single-text API
    const input: Record<string, any> = {
      image_url: options.imageUrl,
      prompt: options.prompt || 'A realistic talking presenter narrating a real estate listing.',
      voice: this.voice,
      acceleration: 'regular', // Optimize for speed/cost balance
    };

    // For single-text model, we need text_input (the model generates TTS internally)
    if (options.text) {
      input.text_input = options.text;
      this.logger.log(`Using text_input (${options.text.length} chars) with voice: ${this.voice}`);
    }

    // Optionally upload and use external audio (if the model supports it)
    if (options.audioPath) {
      try {
        const audioUrl = await this.retryWithBackoff(
          () => this.uploadAudioIfNeeded(options.audioPath!),
          'Audio upload',
          2,
          2000
        );
        if (audioUrl) {
          input.audio_url = audioUrl;
          // When using external audio, we might not need text_input
          delete input.text_input;
          this.logger.log(`Using uploaded audio URL: ${audioUrl.slice(0, 80)}...`);
        }
      } catch (audioError: any) {
        this.logger.warn(`Audio upload failed, falling back to text_input: ${audioError?.message}`);
      }
    }

    this.logger.log(`Fal.ai input params: ${JSON.stringify({ ...input, image_url: '[REDACTED]', audio_url: input.audio_url ? '[UPLOADED]' : undefined })}`);

    try {
      const result = await this.subscribeWithTimeout(
        this.model,
        input,
        options.onProgress,
        600000 // 10 minute timeout
      );

      this.logger.log(`Fal.ai raw result keys: ${Object.keys(result || {}).join(', ')}`);

      const data = (result as any)?.data || result;
      const videoUrl =
        data?.video?.url ||
        data?.video_url ||
        data?.output?.video?.url ||
        data?.output?.video_url ||
        (result as any)?.video?.url ||
        (result as any)?.video_url;

      if (!videoUrl) {
        this.logger.error(`Fal.ai response structure: ${JSON.stringify(result).slice(0, 500)}`);
        throw new Error('Fal.ai did not return a video url');
      }

      this.logger.log(`Fal.ai video generated: ${videoUrl.slice(0, 80)}...`);
      return { videoUrl };
    } catch (error: any) {
      this.logger.error(`Fal.ai API error: ${error?.message || error}`);
      if (error?.body) {
        this.logger.error(`Fal.ai error body: ${JSON.stringify(error.body).slice(0, 500)}`);
      }
      // Re-throw FalQueueTimeoutError as-is for special handling
      if (error instanceof FalQueueTimeoutError) {
        throw error;
      }
      throw new Error(`Fal.ai generation failed: ${error?.message || error}`);
    }
  }

  /**
   * Generate video from image with motion effects using Kling model
   * @param options Image-to-video generation options
   */
  async generateImageToVideo(options: FalImageToVideoOptions): Promise<FalImageToVideoResult> {
    if (!this.isAvailable()) {
      throw new Error('Fal.ai is not available');
    }

    const { imageUrl, prompt, duration = 5, aspectRatio = '16:9', onProgress } = options;

    // Use Kling model for image-to-video with camera motion
    const model = 'fal-ai/kling-video/v2.6/pro/image-to-video';

    this.logger.log(`Fal.ai image-to-video starting with model: ${model}`);
    this.logger.log(`Prompt: ${prompt.slice(0, 100)}...`);

    const input: Record<string, any> = {
      image_url: imageUrl,
      prompt,
      duration: String(duration), // Kling expects string "5" or "10"
      aspect_ratio: aspectRatio,
    };

    this.logger.log(
      `Fal.ai image-to-video params: ${JSON.stringify({ ...input, image_url: '[REDACTED]' })}`,
    );

    try {
      const result = await this.subscribeWithTimeout(model, input, onProgress, 300000); // 5 minute timeout

      this.logger.log(`Fal.ai i2v raw result keys: ${Object.keys(result || {}).join(', ')}`);

      const data = (result as any)?.data || result;
      const videoUrl =
        data?.video?.url ||
        data?.video_url ||
        data?.output?.video?.url ||
        data?.output?.video_url ||
        (result as any)?.video?.url ||
        (result as any)?.video_url;

      if (!videoUrl) {
        this.logger.error(`Fal.ai i2v response structure: ${JSON.stringify(result).slice(0, 500)}`);
        throw new Error('Fal.ai did not return a video url');
      }

      this.logger.log(`Fal.ai image-to-video generated: ${videoUrl.slice(0, 80)}...`);

      return {
        videoUrl,
        duration: data?.duration || duration,
      };
    } catch (error: any) {
      this.logger.error(`Fal.ai image-to-video error: ${error?.message || error}`);
      if (error?.body) {
        this.logger.error(`Fal.ai error body: ${JSON.stringify(error.body).slice(0, 500)}`);
      }
      if (error instanceof FalQueueTimeoutError) {
        throw error;
      }
      throw new Error(`Fal.ai image-to-video failed: ${error?.message || error}`);
    }
  }
}
