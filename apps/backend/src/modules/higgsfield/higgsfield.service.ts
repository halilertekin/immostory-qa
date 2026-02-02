/**
 * Higgsfield Service
 * Generates avatar videos using Higgsfield.ai API
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';

const writeFile = promisify(fs.writeFile);
const mkdir = promisify(fs.mkdir);
const unlink = promisify(fs.unlink);

export interface AvatarConfig {
  avatarId?: string;
  customAvatarImage?: string; // Base64 or URL
  position: 'left' | 'right';
  scale: number; // 0.5-1.0
}

export interface AvatarVideoOptions {
  script: string;
  language: 'nl' | 'fr' | 'en';
  avatarConfig: AvatarConfig;
  duration?: number; // Target duration in seconds
}

export interface AvatarVideoResult {
  videoPath: string;
  duration: number;
  width: number;
  height: number;
  format: 'mp4';
}

export interface AvailableAvatar {
  id: string;
  name: string;
  language?: string;
  previewUrl?: string;
  category?: string;
}

@Injectable()
export class HiggsfieldService {
  private readonly logger = new Logger(HiggsfieldService.name);
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly enabled: boolean;
  private readonly timeout: number;
  private readonly tempDir: string;
  private readonly httpClient: AxiosInstance;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('HIGGSFIELD_API_KEY') || '';
    const apiSecret = this.config.get<string>('HIGGSFIELD_API_SECRET') || this.apiKey; // Fallback to key if secret not provided
    // Official base URL from documentation: https://platform.higgsfield.ai
    this.baseUrl = this.config.get<string>('HIGGSFIELD_API_BASE_URL') || 'https://platform.higgsfield.ai';
    this.enabled = this.config.get<boolean>('HIGGSFIELD_ENABLED') !== false;
    this.timeout = this.config.get<number>('HIGGSFIELD_TIMEOUT_MS') || 120000; // 2 minutes default (increased from 30s)
    this.tempDir = this.config.get<string>('TEMP_DIR') || path.join(process.cwd(), 'tmp', 'avatars');

    // Ensure temp directory exists
    if (!fs.existsSync(this.tempDir)) {
      fs.mkdirSync(this.tempDir, { recursive: true });
    }

    // Create HTTP client with authentication
    // Note: Higgsfield uses "Key" format: Authorization: Key {api_key}:{api_key_secret}
    // If HIGGSFIELD_API_SECRET is not set, use apiKey as both key and secret
    this.httpClient = axios.create({
      baseURL: this.baseUrl,
      timeout: this.timeout,
      headers: {
        'Authorization': `Key ${this.apiKey}:${apiSecret}`, // Format: Key {key}:{secret}
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });

    if (!this.enabled) {
      this.logger.warn('Higgsfield service is disabled (HIGGSFIELD_ENABLED=false)');
    } else if (!this.apiKey) {
      this.logger.warn('Higgsfield API key not configured (HIGGSFIELD_API_KEY missing)');
    } else {
      this.logger.log('Higgsfield service initialized');
    }
  }

  /**
   * Check if Higgsfield service is available
   */
  isAvailable(): boolean {
    return this.enabled && !!this.apiKey;
  }

  /**
   * Get list of available avatars
   * Note: Higgsfield uses model-based endpoints, so we return common avatar model IDs
   */
  async getAvailableAvatars(): Promise<AvailableAvatar[]> {
    if (!this.isAvailable()) {
      throw new Error('Higgsfield service is not available');
    }

    try {
      const configuredAvatarsRaw = this.config.get<string>('HIGGSFIELD_AVAILABLE_AVATARS_JSON') || '';
      if (configuredAvatarsRaw) {
        try {
          const parsed = JSON.parse(configuredAvatarsRaw) as AvailableAvatar[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        } catch (parseError: any) {
          this.logger.warn(`Failed to parse HIGGSFIELD_AVAILABLE_AVATARS_JSON: ${parseError?.message || parseError}`);
        }
      }

      // Higgsfield doesn't have a direct /avatars endpoint
      // Instead, we return common avatar model IDs based on documentation
      // Users can also use custom avatars via Soul ID
      const commonAvatars: AvailableAvatar[] = [
        {
          id: 'd983d113-94c5-4334-bbe8-d045871a5ed0',
          name: 'Kylar',
          category: 'influencer',
          previewUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_327L2XkFlJG1PaBSyLdUlpAMI6E/hf_20260127_061204_5a460c8d-683b-4a82-850c-2b36aecc1e60_min.webp',
        },
        {
          id: '4a186f89-5d20-431f-8d64-4471db123794',
          name: 'Ariel',
          category: 'influencer',
          previewUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_327L2XkFlJG1PaBSyLdUlpAMI6E/hf_20260127_055549_213d446b-91a7-4e79-a012-ef6562b64633_min.webp',
        },
        {
          id: 'ee36273d-41b0-446f-83b8-d302434cc0e0',
          name: 'Link',
          category: 'influencer',
          previewUrl: 'https://d8j0ntlcm91z4.cloudfront.net/user_327L2XkFlJG1PaBSyLdUlpAMI6E/hf_20260122_025609_09c3e1e9-2d15-4478-a630-96de022031a3_min.webp',
        },
        // Add more common avatar model IDs as discovered
      ];

      // Try to fetch from API if endpoint exists
      try {
        const response = await this.httpClient.get('/avatars');
        if (response.data?.avatars && Array.isArray(response.data.avatars)) {
          return response.data.avatars;
        }
      } catch (apiError: any) {
        // If endpoint doesn't exist, return common avatars
        this.logger.debug('Avatars endpoint not available, using common avatars list');
      }

      return commonAvatars;
    } catch (error: any) {
      this.logger.error('Failed to fetch available avatars:', error.message);
      throw new Error(`Failed to fetch avatars: ${error.message}`);
    }
  }

  /**
   * Retry helper with exponential backoff
   */
  private async retryWithBackoff<T>(
    fn: () => Promise<T>,
    context: string,
    maxRetries = 3,
    baseDelay = 1000
  ): Promise<T> {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        const isLastAttempt = attempt === maxRetries - 1;
        const isTimeout = error.code === 'ECONNABORTED' || error.message?.includes('timeout');

        // Don't retry non-timeout errors
        if (!isTimeout && !isLastAttempt) {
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
   * Poll for request completion with retry logic
   */
  private async pollForResult(
    statusEndpoint: string,
    requestId: string,
    maxPolls = 60,
    pollInterval = 5000
  ): Promise<any> {
    for (let attempt = 0; attempt < maxPolls; attempt++) {
      try {
        const statusResponse = await this.httpClient.get(statusEndpoint, {
          timeout: 30000, // 30s timeout per status check
        });
        const status = statusResponse.data?.status;

        if (status === 'completed') {
          return statusResponse.data;
        } else if (status === 'failed' || status === 'nsfw') {
          const errorMsg = statusResponse.data?.error || statusResponse.data?.detail || 'Unknown error';
          throw new Error(`Avatar generation ${status}: ${errorMsg}`);
        } else if (status === 'in_progress' || status === 'queued') {
          this.logger.debug(`Request ${requestId}: ${status} (${attempt + 1}/${maxPolls})`);
          await new Promise(resolve => setTimeout(resolve, pollInterval));
          continue;
        } else {
          this.logger.warn(`Request ${requestId}: Unknown status "${status}", continuing to poll...`);
          await new Promise(resolve => setTimeout(resolve, pollInterval));
        }
      } catch (error: any) {
        // Retry on timeout, fail on other errors
        if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
          this.logger.warn(`Status check timeout for ${requestId} (attempt ${attempt + 1}/${maxPolls})`);
          if (attempt === maxPolls - 1) {
            throw new Error(`Avatar generation polling timeout after ${maxPolls * pollInterval / 1000}s`);
          }
          await new Promise(resolve => setTimeout(resolve, pollInterval));
          continue;
        }
        throw error;
      }
    }
    throw new Error(`Avatar generation timeout: Request ${requestId} did not complete after ${maxPolls * pollInterval / 1000}s (may still be processing)`);
  }

  /**
   * Generate avatar video from script
   */
  async generateAvatarVideo(
    options: AvatarVideoOptions
  ): Promise<AvatarVideoResult> {
    if (!this.isAvailable()) {
      throw new Error('Higgsfield service is not available');
    }

    const { script, language, avatarConfig, duration } = options;
    const startTime = Date.now();

    this.logger.log(
      `Generating avatar video: ${script.length} chars, language: ${language}, position: ${avatarConfig.position}`
    );

    try {
      // Map language codes to Higgsfield language codes
      const languageMap: Record<string, string> = {
        nl: 'nl',
        fr: 'fr',
        en: 'en',
      };
      const higgsfieldLanguage = languageMap[language] || 'en';

      const modelCandidates = this.getAvatarModelCandidates(avatarConfig.avatarId);

      // Prepare payload according to Higgsfield API format
      const apiPayload: any = {
        prompt: script, // Text prompt for avatar to speak
        language: higgsfieldLanguage,
      };

      // If custom avatar image is provided, use image_url
      if (avatarConfig.customAvatarImage) {
        // If it's a URL, use directly; if base64, convert to data URL
        if (avatarConfig.customAvatarImage.startsWith('http')) {
          apiPayload.image_url = avatarConfig.customAvatarImage;
        } else {
          // Base64 image - convert to data URL
          apiPayload.image_url = `data:image/jpeg;base64,${avatarConfig.customAvatarImage}`;
        }
      }

      if (duration) {
        apiPayload.duration = duration;
      }

      // Submit generation request (async pattern) with retry
      // Higgsfield API: POST /{avatarId} with { prompt, language, ... }
      let response: any;
      let usedModel: string | null = null;
      this.logger.log(`Avatar model candidates: ${modelCandidates.join(', ')}`);

      for (const modelId of modelCandidates) {
        const endpoint = `/${modelId}`;
        try {
          this.logger.log(`Submitting avatar generation request to ${endpoint}`);
          this.logger.debug(`Payload: ${JSON.stringify(apiPayload)}`);

          response = await this.retryWithBackoff(
            () => this.httpClient.post(endpoint, apiPayload, {
              timeout: this.timeout * 2,
            }),
            `Model submission (${modelId})`,
            2, // 2 retries for submission
            2000 // 2s base delay
          );

          this.logger.log(`Avatar generation accepted by model ${modelId}`);
          this.logger.debug(`Response: ${JSON.stringify(response.data)}`);
          usedModel = modelId;
          break;
        } catch (error: any) {
          const status = error?.response?.status;
          const detail = error?.response?.data?.detail;
          const errorData = error?.response?.data;

          this.logger.warn(
            `Avatar model ${modelId} failed: status=${status}, detail=${detail || 'N/A'}`,
          );
          if (errorData) {
            this.logger.debug(`Error response: ${JSON.stringify(errorData)}`);
          }

          // Continue to next candidate on 404 or "model not found"
          if (status === 404 || (typeof detail === 'string' && detail.toLowerCase().includes('model not found'))) {
            this.logger.warn(`Avatar model not found (${modelId}), trying next candidate...`);
            continue;
          }

          // For 401/403, don't continue - it's an auth issue
          if (status === 401 || status === 403) {
            this.logger.error(`Higgsfield authentication failed: ${status}`);
            throw new Error(`Higgsfield authentication failed (${status}): Check HIGGSFIELD_API_KEY`);
          }

          throw error;
        }
      }

      if (!response) {
        throw new Error('No available Higgsfield avatar model accepted the request');
      }

      // Higgsfield returns async response with request_id
      const requestId = response.data?.request_id;
      if (!requestId) {
        this.logger.error('API response:', JSON.stringify(response.data, null, 2));
        throw new Error('No request_id returned from Higgsfield API');
      }

      this.logger.log(`Avatar generation request submitted: ${requestId} (model=${usedModel})`);

      // Poll for completion with retry logic
      const statusEndpoint = `/requests/${requestId}/status`;
      const resultData = await this.pollForResult(statusEndpoint, requestId, 60, 5000);

      // Get video URL from response
      const videoUrl = resultData?.video?.url;
      if (!videoUrl) {
        throw new Error('Video URL not found in completed response');
      }

      // Download video with retry
      this.logger.log(`Downloading avatar video from: ${videoUrl}`);
      const videoResponse = await this.retryWithBackoff(
        () => axios.get(videoUrl, {
          responseType: 'arraybuffer',
          timeout: this.timeout * 2,
        }),
        'Video download',
        3,
        2000
      );

      // Save video to temporary file
      const timestamp = Date.now();
      const videoFilename = `avatar_${timestamp}.mp4`;
      const videoPath = path.join(this.tempDir, videoFilename);

      await writeFile(videoPath, videoResponse.data);

      // Get video metadata (duration, dimensions)
      // Note: You may need to use ffprobe or similar to get actual video metadata
      // For now, we'll estimate based on script length
      const estimatedDuration = duration || this.estimateDuration(script);
      const videoMetadata = {
        duration: estimatedDuration,
        width: 1080, // Default avatar video width
        height: 1920, // Default avatar video height (portrait)
      };

      this.logger.log(
        `Avatar video generated: ${videoPath} (${Date.now() - startTime}ms)`
      );

      return {
        videoPath,
        duration: videoMetadata.duration,
        width: videoMetadata.width,
        height: videoMetadata.height,
        format: 'mp4',
      };
    } catch (error: any) {
      this.logger.error('Failed to generate avatar video:', error.message);
      if (error.response) {
        this.logger.error('API response:', error.response.status, error.response.data);
      }
      throw new Error(`Avatar generation failed: ${error.message}`);
    }
  }

  /**
   * Get avatar/model ID candidates for video generation
   *
   * Note: Higgsfield uses avatar UUIDs as "model" endpoints.
   * The API pattern is POST /{avatarId} with the generation payload.
   * Unlike Kling.ai which uses 'kling-avatar/v1' style model paths,
   * Higgsfield expects direct avatar IDs like 'd983d113-94c5-4334-bbe8-d045871a5ed0'.
   */
  private getAvatarModelCandidates(preferred?: string): string[] {
    const envSingle = this.config.get<string>('HIGGSFIELD_AVATAR_MODEL_ID');
    const envList = this.config.get<string>('HIGGSFIELD_AVATAR_MODELS');
    const fromList = envList ? envList.split(',').map((s) => s.trim()).filter(Boolean) : [];

    // Default Higgsfield avatar IDs (from getAvailableAvatars())
    // These are actual Higgsfield avatar UUIDs, not Kling.ai model paths
    const defaultAvatarIds = [
      'd983d113-94c5-4334-bbe8-d045871a5ed0', // Kylar
      '4a186f89-5d20-431f-8d64-4471db123794', // Ariel
      'ee36273d-41b0-446f-83b8-d302434cc0e0', // Link
    ];

    const candidates = [
      preferred,
      envSingle,
      ...fromList,
      ...defaultAvatarIds,
    ].filter(Boolean) as string[];

    return Array.from(new Set(candidates));
  }

  /**
   * Upload custom avatar image
   */
  async uploadCustomAvatar(imageBuffer: Buffer, filename: string): Promise<string> {
    if (!this.isAvailable()) {
      throw new Error('Higgsfield service is not available');
    }

    try {
      // Use form-data package for multipart/form-data upload in Node.js
      // Note: form-data package needs to be installed: pnpm add form-data
      // For now, we'll use a base64 approach or direct buffer upload
      // Adjust according to Higgsfield API requirements
      const response = await this.httpClient.post('/avatars/custom', {
        image: imageBuffer.toString('base64'),
        filename,
      }, {
        headers: {
          'Content-Type': 'application/json',
        },
      });

      return response.data?.avatarId || response.data?.id;
    } catch (error: any) {
      this.logger.error('Failed to upload custom avatar:', error.message);
      throw new Error(`Avatar upload failed: ${error.message}`);
    }
  }

  /**
   * Cleanup temporary video file
   */
  async cleanupVideo(videoPath: string): Promise<void> {
    try {
      if (fs.existsSync(videoPath)) {
        await unlink(videoPath);
        this.logger.debug(`Cleaned up avatar video: ${videoPath}`);
      }
    } catch (error: any) {
      this.logger.warn(`Failed to cleanup avatar video ${videoPath}:`, error.message);
    }
  }

  /**
   * Estimate video duration from script (words per minute)
   */
  private estimateDuration(script: string): number {
    const words = script.split(/\s+/).length;
    const wordsPerMinute = 150; // Average speaking rate
    const durationSeconds = (words / wordsPerMinute) * 60;
    return Math.max(10, Math.ceil(durationSeconds)); // Minimum 10 seconds
  }
}
