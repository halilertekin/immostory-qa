/**
 * HeyGen Service
 * Generates avatar videos using HeyGen API
 * Documentation: https://docs.heygen.com/
 * 
 * Note: HeyGen video URLs expire after 7 days.
 * This service now uploads videos to MinIO/storage for permanent storage.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { StorageService } from '../storage/storage.service';

const writeFile = promisify(fs.writeFile);
const unlink = promisify(fs.unlink);
const readFile = promisify(fs.readFile);

export interface HeyGenAvatarConfig {
  avatarId: string;
  voiceId?: string;
  position?: 'left' | 'right' | 'center' | 'fullscreen';
  scale?: number;
  backgroundType?: 'transparent' | 'blur' | 'brand' | 'custom';
  backgroundUrl?: string;
}

export interface HeyGenVideoOptions {
  script: string;
  language: 'nl' | 'fr' | 'en';
  avatarConfig: HeyGenAvatarConfig;
  duration?: number;
  aspectRatio?: '16:9' | '9:16' | '1:1';
}

export interface HeyGenVideoResult {
  videoPath: string;
  videoUrl: string;
  duration: number;
  width: number;
  height: number;
  format: 'mp4';
}

export interface HeyGenAvatar {
  avatar_id: string;
  avatar_name: string;
  gender?: string;
  preview_image_url?: string;
  preview_video_url?: string;
}

export interface HeyGenVoice {
  voice_id: string;
  name: string;
  language: string;
  gender?: string;
  preview_audio?: string;
}

@Injectable()
export class HeyGenService {
  private readonly logger = new Logger(HeyGenService.name);
  private readonly apiKey: string;
  private readonly fallbackApiKey: string;
  private readonly baseUrl: string = 'https://api.heygen.com';
  private readonly enabled: boolean;
  private readonly timeout: number;
  private readonly tempDir: string;
  private readonly httpClient: AxiosInstance;
  private fallbackHttpClient: AxiosInstance | null = null;
  private readonly defaultAvatarId: string;
  private readonly defaultVoiceId: string;
  private readonly webhookUrl?: string;

  // Default voice IDs by language (from HeyGen dashboard)
  // Note: These should be verified against your HeyGen account
  private readonly defaultVoiceIds: Record<string, string> = {
    'nl-NL': 'c4a1f8c584444a8e8e7e23c1117f11b2', // Dutch
    'fr-FR': 'd8a9cc1f5d2b4f2f8e1c9b4a3f5e6d7c', // French
    'en-US': '2d5b0e5cf36e4c93b4795748a88a9c03', // English
  };

  // Cache for validated voices (keyed by voice_id)
  private validatedVoicesCache: Map<string, { valid: boolean; expiresAt: number }> = new Map();
  private readonly voiceCacheTtlMs = 60 * 60 * 1000; // 1 hour

  constructor(
    private readonly config: ConfigService,
    private readonly storage: StorageService,
  ) {
    this.apiKey = this.config.get<string>('HEYGEN_API_KEY') || '';
    this.fallbackApiKey = this.config.get<string>('HEYGEN_FALLBACK_API_KEY') || '';
    this.enabled = this.config.get<boolean>('HEYGEN_ENABLED') !== false;
    this.timeout = this.config.get<number>('HEYGEN_TIMEOUT_MS') || 300000; // 5 minutes default
    this.tempDir = this.config.get<string>('TEMP_DIR') || path.join(process.cwd(), 'tmp', 'heygen');
    this.defaultAvatarId =
      this.config.get<string>('HEYGEN_DEFAULT_AVATAR_ID') || '1dd90e321e074dacb2d3d9ee4e633524';
    this.defaultVoiceId =
      this.config.get<string>('HEYGEN_DEFAULT_VOICE_ID') || '2d5b0e5cf36e4c93b4795748a88a9c03';
    this.webhookUrl = this.config.get<string>('HEYGEN_WEBHOOK_URL');

    // Ensure temp directory exists
    if (!fs.existsSync(this.tempDir)) {
      fs.mkdirSync(this.tempDir, { recursive: true });
    }

    // Create HTTP client with authentication
    this.httpClient = axios.create({
      baseURL: this.baseUrl,
      timeout: this.timeout,
      headers: {
        'X-API-KEY': this.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    // Create fallback HTTP client if fallback API key is configured
    if (this.fallbackApiKey) {
      this.fallbackHttpClient = axios.create({
        baseURL: this.baseUrl,
        timeout: this.timeout,
        headers: {
          'X-API-KEY': this.fallbackApiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      });
      this.logger.log('HeyGen fallback API key configured');
    }

    if (!this.enabled) {
      this.logger.warn('HeyGen service is disabled (HEYGEN_ENABLED=false)');
    } else if (!this.apiKey) {
      this.logger.warn('HeyGen API key not configured (HEYGEN_API_KEY missing)');
    } else {
      this.logger.log('HeyGen service initialized');
    }
  }

  /**
   * Check if HeyGen service is available
   */
  isAvailable(): boolean {
    return this.enabled && !!this.apiKey;
  }

  /**
   * Check if error is an authentication error (401/403)
   */
  private isAuthError(error: any): boolean {
    return error?.response?.status === 401 || error?.response?.status === 403;
  }

  /**
   * Execute an operation with fallback to secondary API key on auth errors
   */
  private async executeWithFallback<T>(
    operation: (client: AxiosInstance) => Promise<T>,
    operationName: string,
  ): Promise<T> {
    try {
      return await operation(this.httpClient);
    } catch (error: any) {
      // On auth error, try fallback API key if available
      if (this.isAuthError(error) && this.fallbackHttpClient) {
        this.logger.warn(
          `HeyGen primary API key failed (${error?.response?.status}) for ${operationName}, trying fallback...`,
        );
        try {
          const result = await operation(this.fallbackHttpClient);
          this.logger.log(`HeyGen fallback API key succeeded for ${operationName}`);
          return result;
        } catch (fallbackError: any) {
          this.logger.error(
            `HeyGen fallback API key also failed for ${operationName}: ${fallbackError?.message}`,
          );
          throw fallbackError;
        }
      }
      throw error;
    }
  }

  /**
   * Get list of available avatars
   */
  async getAvailableAvatars(): Promise<HeyGenAvatar[]> {
    if (!this.isAvailable()) {
      throw new Error('HeyGen service is not available');
    }

    try {
      const response = await this.executeWithFallback(
        (client) => client.get('/v2/avatars'),
        'getAvailableAvatars',
      );

      if (response.data?.data?.avatars) {
        return response.data.data.avatars;
      }

      return [];
    } catch (error: any) {
      this.logger.error('Failed to fetch HeyGen avatars:', error.message);
      throw new Error(`Failed to fetch avatars: ${error.message}`);
    }
  }

  /**
   * Get list of available voices
   */
  async getAvailableVoices(): Promise<HeyGenVoice[]> {
    if (!this.isAvailable()) {
      throw new Error('HeyGen service is not available');
    }

    try {
      const response = await this.executeWithFallback(
        (client) => client.get('/v2/voices'),
        'getAvailableVoices',
      );

      if (response.data?.data?.voices) {
        return response.data.data.voices;
      }

      return [];
    } catch (error: any) {
      this.logger.error('Failed to fetch HeyGen voices:', error.message);
      throw new Error(`Failed to fetch voices: ${error.message}`);
    }
  }

  /**
   * Validate a voice ID exists in HeyGen account
   * Uses caching to avoid repeated API calls
   */
  async validateVoiceId(voiceId: string): Promise<boolean> {
    if (!this.isAvailable()) {
      this.logger.warn('HeyGen service unavailable, skipping voice validation');
      return true; // Assume valid if service unavailable
    }

    // Check cache first
    const cached = this.validatedVoicesCache.get(voiceId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.valid;
    }

    try {
      const voices = await this.getAvailableVoices();
      const voiceExists = voices.some(v => v.voice_id === voiceId);

      // Cache the result
      this.validatedVoicesCache.set(voiceId, {
        valid: voiceExists,
        expiresAt: Date.now() + this.voiceCacheTtlMs,
      });

      if (!voiceExists) {
        this.logger.warn(`Voice ID not found in HeyGen account: ${voiceId}`);
      }

      return voiceExists;
    } catch (error: any) {
      this.logger.warn(`Failed to validate voice ID ${voiceId}: ${error.message}`);
      // On validation failure, assume valid to not block video generation
      return true;
    }
  }

  /**
   * Resolve voice ID with fallback chain and logging
   * Priority: provided voiceId -> language-specific default -> global default
   */
  async resolveVoiceId(
    providedVoiceId: string | undefined,
    language: string,
  ): Promise<{ voiceId: string; source: string }> {
    // Try provided voice ID first
    if (providedVoiceId) {
      const isValid = await this.validateVoiceId(providedVoiceId);
      if (isValid) {
        this.logger.debug(`Using provided voice ID: ${providedVoiceId}`);
        return { voiceId: providedVoiceId, source: 'provided' };
      }
      this.logger.warn(
        `Provided voice ID ${providedVoiceId} is invalid, falling back to language default`,
      );
    }

    // Try language-specific default
    const languageVoiceId = this.defaultVoiceIds[language];
    if (languageVoiceId) {
      const isValid = await this.validateVoiceId(languageVoiceId);
      if (isValid) {
        this.logger.log(
          `Using language-specific default voice for ${language}: ${languageVoiceId}`,
        );
        return { voiceId: languageVoiceId, source: `language-default:${language}` };
      }
      this.logger.warn(
        `Language default voice ${languageVoiceId} for ${language} is invalid, falling back to global default`,
      );
    } else {
      this.logger.log(`No default voice configured for language ${language}, using global default`);
    }

    // Fall back to global default
    this.logger.log(`Using global default voice: ${this.defaultVoiceId}`);
    return { voiceId: this.defaultVoiceId, source: 'global-default' };
  }

  /**
   * Generate avatar video using HeyGen API V2
   */
  async generateAvatarVideo(options: HeyGenVideoOptions): Promise<HeyGenVideoResult> {
    if (!this.isAvailable()) {
      throw new Error('HeyGen service is not available');
    }

    const { script, language, avatarConfig, aspectRatio = '16:9' } = options;
    const startTime = Date.now();

    this.logger.log(
      `Generating HeyGen avatar video: ${script.length} chars, language: ${language}, avatar: ${avatarConfig.avatarId}`,
    );

    try {
      // Map language to HeyGen voice language codes
      const languageMap: Record<string, string> = {
        nl: 'nl-NL',
        fr: 'fr-FR',
        en: 'en-US',
      };
      const heygenLanguage = languageMap[language] || 'en-US';

      // Determine dimensions based on aspect ratio
      const dimensions = this.getVideoDimensions(aspectRatio);

      // Resolve voice ID with validation and fallback chain
      const { voiceId, source: voiceSource } = await this.resolveVoiceId(
        avatarConfig.voiceId,
        heygenLanguage,
      );
      this.logger.log(`Resolved voice ID: ${voiceId} (source: ${voiceSource})`);

      // Build the video generation payload
      const payload = {
        video_inputs: [
          {
            character: {
              type: 'avatar',
              avatar_id: avatarConfig.avatarId || this.defaultAvatarId,
              avatar_style: 'normal',
            },
            voice: {
              type: 'text',
              input_text: script,
              voice_id: voiceId,
              language: heygenLanguage,
            },
            background: this.buildBackgroundConfig(avatarConfig),
          },
        ],
        dimension: dimensions,
        aspect_ratio: aspectRatio,
        ...(this.webhookUrl && {
          callback_id: `heygen_${Date.now()}`,
          callback_url: `${this.webhookUrl}/complete`,
        }),
      };

      // Submit video generation request
      this.logger.debug('Submitting HeyGen video generation request');
      const createResponse = await this.executeWithFallback(
        (client) => client.post('/v2/video/generate', payload),
        'generateAvatarVideo',
      );

      const videoId = createResponse.data?.data?.video_id;
      if (!videoId) {
        this.logger.error('HeyGen API response:', JSON.stringify(createResponse.data, null, 2));
        throw new Error('No video_id returned from HeyGen API');
      }

      this.logger.log(`HeyGen video generation started: ${videoId}`);

      // Poll for completion
      const result = await this.pollForCompletion(videoId);

      // Download the video
      const videoUrl = result.video_url;
      if (!videoUrl) {
        throw new Error('No video URL in completed response');
      }

      this.logger.log(`Downloading HeyGen video from: ${videoUrl}`);
      const videoResponse = await axios.get(videoUrl, {
        responseType: 'arraybuffer',
        timeout: this.timeout,
      });

      // Save to temporary file
      const timestamp = Date.now();
      const videoFilename = `heygen_${videoId}_${timestamp}.mp4`;
      const videoPath = path.join(this.tempDir, videoFilename);

      await writeFile(videoPath, videoResponse.data);

      // Upload to MinIO/storage for permanent storage (HeyGen URLs expire in 7 days)
      let permanentUrl: string | undefined;
      try {
        const videoBuffer = await readFile(videoPath);
        const storageKey = `avatars/heygen/${videoFilename}`;
        const storageResult = await this.storage.uploadFile(
          storageKey,
          videoBuffer,
          'video/mp4',
        );
        // Get presigned URL for access
        const presigned = await this.storage.getPresignedUrl(storageResult.key);
        permanentUrl = presigned.url;
        this.logger.log(`HeyGen video uploaded to storage: ${storageResult.key}`);
      } catch (uploadError: any) {
        this.logger.warn(`Failed to upload HeyGen video to storage: ${uploadError?.message}`);
        // Continue with local file - video will still work for this session
      }

      this.logger.log(`HeyGen video generated: ${videoPath} (${Date.now() - startTime}ms)`);

      return {
        videoPath,
        videoUrl: permanentUrl || videoUrl, // Prefer permanent URL if available
        duration: result.duration || this.estimateDuration(script),
        width: dimensions.width,
        height: dimensions.height,
        format: 'mp4',
      };
    } catch (error: any) {
      this.logger.error('Failed to generate HeyGen video:', error.message);
      if (error.response) {
        this.logger.error('API response:', error.response.status, error.response.data);
      }
      throw new Error(`HeyGen video generation failed: ${error.message}`);
    }
  }

  /**
   * Generate avatar video using Avatar IV (photo-based)
   */
  async generateAvatarIVVideo(
    photoUrl: string,
    script: string,
    language: 'nl' | 'fr' | 'en',
    voiceId?: string,
  ): Promise<HeyGenVideoResult> {
    if (!this.isAvailable()) {
      throw new Error('HeyGen service is not available');
    }

    const startTime = Date.now();
    this.logger.log(`Generating HeyGen Avatar IV video from photo: ${photoUrl.substring(0, 50)}...`);

    try {
      const languageMap: Record<string, string> = {
        nl: 'nl-NL',
        fr: 'fr-FR',
        en: 'en-US',
      };

      const heygenLanguage = languageMap[language] || 'en-US';
      // Resolve voice ID with validation and fallback chain
      const { voiceId: resolvedVoiceId, source: voiceSource } = await this.resolveVoiceId(
        voiceId,
        heygenLanguage,
      );
      this.logger.log(`Resolved voice ID for Avatar IV: ${resolvedVoiceId} (source: ${voiceSource})`);

      const payload = {
        video_inputs: [
          {
            character: {
              type: 'talking_photo',
              talking_photo_url: photoUrl,
            },
            voice: {
              type: 'text',
              input_text: script,
              voice_id: resolvedVoiceId,
              language: heygenLanguage,
            },
          },
        ],
        dimension: { width: 1920, height: 1080 },
      };

      const createResponse = await this.executeWithFallback(
        (client) => client.post('/v2/video/av4/generate', payload),
        'generateAvatarIVVideo',
      );

      const videoId = createResponse.data?.data?.video_id;
      if (!videoId) {
        throw new Error('No video_id returned from HeyGen Avatar IV API');
      }

      this.logger.log(`HeyGen Avatar IV generation started: ${videoId}`);

      const result = await this.pollForCompletion(videoId);

      const videoUrl = result.video_url;
      const videoResponse = await axios.get(videoUrl, {
        responseType: 'arraybuffer',
        timeout: this.timeout,
      });

      const timestamp = Date.now();
      const videoFilename = `heygen_av4_${videoId}_${timestamp}.mp4`;
      const videoPath = path.join(this.tempDir, videoFilename);

      await writeFile(videoPath, videoResponse.data);

      this.logger.log(`HeyGen Avatar IV video generated: ${videoPath} (${Date.now() - startTime}ms)`);

      return {
        videoPath,
        videoUrl,
        duration: result.duration || this.estimateDuration(script),
        width: 1920,
        height: 1080,
        format: 'mp4',
      };
    } catch (error: any) {
      this.logger.error('Failed to generate HeyGen Avatar IV video:', error.message);
      throw new Error(`HeyGen Avatar IV generation failed: ${error.message}`);
    }
  }

  /**
   * Poll for video completion
   */
  private async pollForCompletion(
    videoId: string,
    maxPolls = 120,
    pollInterval = 5000,
  ): Promise<any> {
    for (let attempt = 0; attempt < maxPolls; attempt++) {
      try {
        const response = await this.executeWithFallback(
          (client) => client.get(`/v1/video_status.get?video_id=${videoId}`),
          'pollForCompletion',
        );
        const status = response.data?.data?.status;

        if (status === 'completed') {
          return response.data.data;
        } else if (status === 'failed') {
          const errorData = response.data?.data?.error;
          const errorMsg = typeof errorData === 'string' 
            ? errorData 
            : errorData 
              ? JSON.stringify(errorData) 
              : 'Unknown error';
          this.logger.error(`HeyGen video ${videoId} failed:`, errorMsg);
          throw new Error(`HeyGen video generation failed: ${errorMsg}`);
        } else if (status === 'processing' || status === 'pending') {
          this.logger.debug(`HeyGen video ${videoId}: ${status} (${attempt + 1}/${maxPolls})`);
          await this.sleep(pollInterval);
          continue;
        } else {
          this.logger.warn(`HeyGen video ${videoId}: Unknown status "${status}"`);
          await this.sleep(pollInterval);
        }
      } catch (error: any) {
        if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
          this.logger.warn(`Status check timeout for ${videoId} (attempt ${attempt + 1})`);
          if (attempt === maxPolls - 1) {
            throw new Error(`HeyGen polling timeout after ${(maxPolls * pollInterval) / 1000}s`);
          }
          await this.sleep(pollInterval);
          continue;
        }
        throw error;
      }
    }
    throw new Error(`HeyGen video ${videoId} did not complete after ${(maxPolls * pollInterval) / 1000}s`);
  }

  /**
   * Build background configuration
   */
  private buildBackgroundConfig(avatarConfig: HeyGenAvatarConfig): any {
    const bgType = avatarConfig.backgroundType || 'transparent';

    switch (bgType) {
      case 'custom':
        return {
          type: 'image',
          url: avatarConfig.backgroundUrl,
        };
      case 'blur':
        return {
          type: 'color',
          value: '#1a1a2e',
        };
      case 'brand':
        return {
          type: 'image',
          url: avatarConfig.backgroundUrl,
        };
      case 'transparent':
      default:
        return {
          type: 'color',
          value: '#00FF00', // Green screen for transparency
        };
    }
  }

  /**
   * Get video dimensions based on aspect ratio
   * Note: Using 720p for HeyGen free/basic plans (1080p requires higher plan)
   */
  private getVideoDimensions(aspectRatio: string): { width: number; height: number } {
    // Use 720p dimensions for compatibility with basic HeyGen plans
    // TODO: Make this configurable via HEYGEN_MAX_RESOLUTION env var
    switch (aspectRatio) {
      case '9:16':
        return { width: 720, height: 1280 };
      case '1:1':
        return { width: 720, height: 720 };
      case '16:9':
      default:
        return { width: 1280, height: 720 };
    }
  }

  /**
   * Estimate duration from script
   */
  private estimateDuration(script: string): number {
    const words = script.split(/\s+/).length;
    const wordsPerMinute = 150;
    const durationSeconds = (words / wordsPerMinute) * 60;
    return Math.max(10, Math.ceil(durationSeconds));
  }

  /**
   * Cleanup temporary video file
   */
  async cleanupVideo(videoPath: string): Promise<void> {
    try {
      if (fs.existsSync(videoPath)) {
        await unlink(videoPath);
        this.logger.debug(`Cleaned up HeyGen video: ${videoPath}`);
      }
    } catch (error: any) {
      this.logger.warn(`Failed to cleanup HeyGen video ${videoPath}:`, error.message);
    }
  }

  /**
   * Handle webhook callback
   */
  async handleWebhook(payload: any): Promise<void> {
    this.logger.log(`HeyGen webhook received: ${JSON.stringify(payload)}`);

    const { event_type, video_id, status, video_url, error } = payload;

    if (event_type === 'video.completed') {
      this.logger.log(`HeyGen video completed: ${video_id}, URL: ${video_url}`);
      // Emit event or update job status
    } else if (event_type === 'video.failed') {
      this.logger.error(`HeyGen video failed: ${video_id}, Error: ${error}`);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
