import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import {
  type ScrapeCompletePayload,
  type VideoCompletePayload,
  type PublishCompletePayload,
} from '@dakdak/shared';
import { VideosService } from '../videos/videos.service';
import { SocialService } from '../social/social.service';

@Injectable()
export class WorkflowsService {
  private readonly logger = new Logger(WorkflowsService.name);
  private readonly n8nWebhookUrl: string;
  private readonly webhookSecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly videosService: VideosService,
    private readonly socialService: SocialService,
  ) {
    this.n8nWebhookUrl = this.config.get<string>('N8N_WEBHOOK_URL', '');
    this.webhookSecret = this.config.get<string>('WEBHOOK_SECRET', '');
  }

  /**
   * Trigger scraping workflow for specific sources or all
   */
  async triggerScrape(sources?: string[]): Promise<{ jobId: string }> {
    try {
      const response = await fetch(`${this.n8nWebhookUrl}/scrape`, {
        method: 'POST',
        headers: this.createSignedHeaders(),
        body: JSON.stringify({ sources }),
      });

      if (!response.ok) {
        throw new Error(`Failed to trigger scrape: ${response.statusText}`);
      }

      const data = await response.json();
      return { jobId: data.jobId };
    } catch (error) {
      this.logger.error('Error triggering scrape workflow:', error);
      throw error;
    }
  }

  /**
   * Trigger video generation workflow
   */
  async triggerVideo(videoId: string): Promise<void> {
    try {
      await fetch(`${this.n8nWebhookUrl}/video-generate`, {
        method: 'POST',
        headers: this.createSignedHeaders(),
        body: JSON.stringify({ videoId }),
      });
    } catch (error) {
      this.logger.error('Error triggering video workflow:', error);
      throw error;
    }
  }

  /**
   * Trigger job-based video pipeline (URL -> video)
   */
  async triggerJob(payload: {
    jobId: string;
    url: string;
    language: string;
    style: string;
    duration: number;
    correlationId: string;
  }): Promise<void> {
    try {
      await fetch(`${this.n8nWebhookUrl}/job-create`, {
        method: 'POST',
        headers: this.createSignedHeaders(),
        body: JSON.stringify(payload),
      });
    } catch (error) {
      this.logger.error('Error triggering job workflow:', error);
      throw error;
    }
  }

  /**
   * Trigger social publishing workflow
   */
  async triggerPublish(postId: string): Promise<void> {
    try {
      await fetch(`${this.n8nWebhookUrl}/social-publish`, {
        method: 'POST',
        headers: this.createSignedHeaders(),
        body: JSON.stringify({ postId }),
      });
    } catch (error) {
      this.logger.error('Error triggering publish workflow:', error);
      throw error;
    }
  }

  /**
   * Handle scrape complete webhook callback
   */
  async handleScrapeComplete(payload: ScrapeCompletePayload): Promise<void> {
    this.logger.log(`Scrape complete: ${payload.source} - ${payload.stats.total} listings`);
    // Could trigger notifications or other actions here
  }

  /**
   * Handle video complete webhook callback
   */
  async handleVideoComplete(payload: VideoCompletePayload): Promise<void> {
    this.logger.log(`Video complete: ${payload.videoId} - ${payload.status}`);

    if (payload.status === 'completed' && payload.videoUrl) {
      // Update video with final URLs
      await this.videosService.updateStatus(payload.videoId, 'completed', {
        videoUrl: payload.videoUrl,
        thumbnailUrl: payload.thumbnailUrl,
      });
    } else if (payload.status === 'failed') {
      await this.videosService.updateStatus(payload.videoId, 'failed', {
        errorMessage: payload.error,
      });
    }
  }

  /**
   * Handle publish complete webhook callback
   */
  async handlePublishComplete(payload: PublishCompletePayload): Promise<void> {
    this.logger.log(`Publish complete: ${payload.postId} - ${payload.status}`);

    if (payload.status === 'published') {
      await this.socialService.updatePostStatus(payload.postId, 'published', {
        postUrl: payload.postUrl,
        externalPostId: payload.externalPostId,
      });
    } else if (payload.status === 'failed') {
      await this.socialService.updatePostStatus(payload.postId, 'failed', {
        errorMessage: payload.error,
      });
    }
  }

  /**
   * Get workflow execution status
   */
  async getExecutionStatus(executionId: string): Promise<unknown> {
    try {
      const response = await fetch(
        `${this.n8nWebhookUrl}/execution/${executionId}`,
        {
          headers: this.createSignedHeaders(),
        },
      );

      if (!response.ok) {
        throw new Error(`Failed to get status: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      this.logger.error('Error getting workflow status:', error);
      throw error;
    }
  }

  /**
   * Create signed headers for n8n webhook requests
   */
  private createSignedHeaders(): Record<string, string> {
    const timestamp = Date.now().toString();
    const signature = this.createSignature(timestamp);

    return {
      'Content-Type': 'application/json',
      'X-Webhook-Timestamp': timestamp,
      'X-Webhook-Signature': signature,
    };
  }

  /**
   * Create HMAC signature
   */
  private createSignature(timestamp: string): string {
    return createHmac('sha256', this.webhookSecret)
      .update(timestamp)
      .digest('hex');
  }
}
