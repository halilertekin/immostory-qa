import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import jwt from 'jsonwebtoken';

export type KlingImageToVideoOptions = {
  imageUrl: string;
  prompt?: string;
  duration?: number;
  modelName?: string;
  mode?: string;
};

export type KlingVideoResult = {
  videoUrl: string;
  duration?: number;
  width?: number;
  height?: number;
  format: 'mp4';
};

@Injectable()
export class KlingAiService {
  private readonly logger = new Logger(KlingAiService.name);
  private readonly accessKey: string;
  private readonly secretKey: string;
  private readonly baseUrl: string;
  private readonly enabled: boolean;
  private readonly timeoutMs: number;
  private readonly pollIntervalMs: number;
  private readonly maxPollMs: number;
  private readonly statusEndpointTemplate: string;
  private readonly httpClient: AxiosInstance;

  constructor(private readonly config: ConfigService) {
    this.accessKey = this.config.get<string>('KLINGAI_ACCESS_KEY') || '';
    this.secretKey = this.config.get<string>('KLINGAI_SECRET_KEY') || '';
    this.baseUrl = this.config.get<string>('KLINGAI_BASE_URL') || 'https://api-singapore.klingai.com';
    this.enabled = this.config.get<boolean>('KLINGAI_ENABLED') !== false;
    this.timeoutMs = Number(this.config.get<string>('KLINGAI_TIMEOUT_MS') || 30000);
    this.pollIntervalMs = Number(this.config.get<string>('KLINGAI_POLL_INTERVAL_MS') || 2500);
    this.maxPollMs = Number(this.config.get<string>('KLINGAI_MAX_POLL_MS') || 120000);
    this.statusEndpointTemplate =
      this.config.get<string>('KLINGAI_STATUS_ENDPOINT_TEMPLATE') || '/v1/videos/tasks/{task_id}';

    this.httpClient = axios.create({
      baseURL: this.baseUrl,
      timeout: this.timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
    });

    if (!this.enabled) {
      this.logger.warn('KlingAI service is disabled (KLINGAI_ENABLED=false)');
    } else if (!this.accessKey || !this.secretKey) {
      this.logger.warn('KlingAI credentials missing (KLINGAI_ACCESS_KEY/KLINGAI_SECRET_KEY)');
    } else {
      this.logger.log('KlingAI service initialized');
    }
  }

  isAvailable(): boolean {
    return this.enabled && !!this.accessKey && !!this.secretKey;
  }

  private createJwtToken(): string {
    const now = Math.floor(Date.now() / 1000);
    return jwt.sign(
      {
        iss: this.accessKey,
        exp: now + 1800,
        nbf: now - 5,
      },
      this.secretKey,
      {
        algorithm: 'HS256',
        header: { alg: 'HS256', typ: 'JWT' },
      }
    );
  }

  private extractVideoUrl(payload: any): string | undefined {
    return (
      payload?.video_url ||
      payload?.videoUrl ||
      payload?.data?.video_url ||
      payload?.data?.videoUrl ||
      payload?.data?.result?.video_url ||
      payload?.data?.result?.videoUrl ||
      payload?.result?.video_url ||
      payload?.result?.videoUrl
    );
  }

  private extractTaskId(payload: any): string | undefined {
    return (
      payload?.task_id ||
      payload?.taskId ||
      payload?.data?.task_id ||
      payload?.data?.taskId
    );
  }

  private async pollForResult(taskId: string): Promise<string> {
    const endpoint = this.statusEndpointTemplate.replace('{task_id}', taskId);
    const startedAt = Date.now();

    while (Date.now() - startedAt < this.maxPollMs) {
      const token = this.createJwtToken();
      const response = await this.httpClient.get(endpoint, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const videoUrl = this.extractVideoUrl(response.data);
      if (videoUrl) return videoUrl;

      const status =
        response?.data?.status ||
        response?.data?.data?.status ||
        response?.data?.result?.status;

      if (typeof status === 'string') {
        const normalized = status.toLowerCase();
        if (['failed', 'error', 'canceled', 'cancelled'].includes(normalized)) {
          throw new Error(`KlingAI task ${taskId} failed with status: ${status}`);
        }
      }

      await new Promise((resolve) => setTimeout(resolve, this.pollIntervalMs));
    }

    throw new Error('KlingAI task timeout');
  }

  async generateImageToVideo(options: KlingImageToVideoOptions): Promise<KlingVideoResult> {
    if (!this.isAvailable()) {
      throw new Error('KlingAI service is not available');
    }

    const payload = {
      model_name: options.modelName || this.config.get<string>('KLINGAI_MODEL_NAME') || 'kling-v1',
      mode: options.mode || this.config.get<string>('KLINGAI_MODE') || 'pro',
      duration: String(options.duration || Number(this.config.get<string>('KLINGAI_DURATION_SECONDS') || 5)),
      image: options.imageUrl,
      prompt: options.prompt || '',
    };

    const token = this.createJwtToken();
    let response;
    try {
      response = await this.httpClient.post('/v1/videos/image2video', payload, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (error: any) {
      const status = error?.response?.status;
      const data = error?.response?.data;
      this.logger.warn(`KlingAI image2video failed: ${status || 'unknown'} ${JSON.stringify(data || {})}`);
      throw error;
    }

    const directUrl = this.extractVideoUrl(response.data);
    if (directUrl) {
      return { videoUrl: directUrl, format: 'mp4' };
    }

    const taskId = this.extractTaskId(response.data);
    if (!taskId) {
      throw new Error('KlingAI task id not found');
    }

    const videoUrl = await this.pollForResult(taskId);
    return { videoUrl, format: 'mp4' };
  }
}
