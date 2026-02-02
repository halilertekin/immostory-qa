import { Injectable, NotFoundException, Inject } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { DATABASE_CONNECTION } from '../../database/database.module';
import type { Database } from '../../database/database.module';
import { DatabaseModule } from '../../database/database.module';
import { videos, listings, type Video } from '@dakdak/database';
import { eq, and, sql } from 'drizzle-orm';
import {
  CreateVideoRequestDto,
  UpdateVideoRequestDto,
} from './dto';
import { VideoStatus, VideoLanguage, VideoStyle } from '@dakdak/shared';
import { QueueService } from '../queue/queue.service';

@Injectable()
export class VideosService {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: Database,
    private readonly queue: QueueService,
  ) { }

  /**
   * Create a new video request
   */
  async requestVideo(
    userId: string,
    dto: CreateVideoRequestDto,
  ): Promise<Video> {
    // Verify listing exists
    const [listing] = await this.db
      .select()
      .from(listings)
      .where(eq(listings.id, dto.listingId))
      .limit(1);

    if (!listing) {
      throw new NotFoundException(`Listing with ID ${dto.listingId} not found`);
    }

    // Check for existing video in progress
    const [existing] = await this.db
      .select()
      .from(videos)
      .where(
        and(
          eq(videos.listingId, dto.listingId),
          eq(videos.requestedBy, userId),
        ),
      )
      .limit(1);

    if (existing && existing.status === 'pending') {
      return existing;
    }

    // Create new video request
    const [video] = await this.db
      .insert(videos)
      .values({
        id: crypto.randomUUID(),
        listingId: dto.listingId,
        requestedBy: userId,
        language: dto.language || VideoLanguage.Nl,
        style: dto.style || VideoStyle.Modern,
        duration: dto.duration || null,
        status: VideoStatus.Pending,
      } as any)
      .returning();

    // Dispatch to queue (no n8n dependency)
    const queued = await this.queue.publishVideo(video.id, {
      listingId: dto.listingId,
      language: video.language,
      style: video.style,
      duration: video.duration,
    });

    if (!queued) {
      return this.updateStatus(video.id, VideoStatus.Failed, {
        errorMessage: 'Queue unavailable. Video job not dispatched.',
      });
    }

    return video;
  }

  /**
   * Get video by ID
   */
  async findById(id: string): Promise<Video | null> {
    const [video] = await this.db
      .select()
      .from(videos)
      .where(eq(videos.id, id))
      .limit(1);

    return video || null;
  }

  /**
   * Get user's videos
   */
  async getUserVideos(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<{ data: Video[]; total: number }> {
    const offset = (page - 1) * limit;

    const [countResult] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(videos)
      .where(eq(videos.requestedBy, userId));

    const total = Number(countResult.count);

    const data = await this.db
      .select()
      .from(videos)
      .where(eq(videos.requestedBy, userId))
      .orderBy(sql`${videos.createdAt} DESC`)
      .limit(limit)
      .offset(offset);

    return { data, total };
  }

  /**
   * Update video status (for webhooks)
   */
  async updateStatus(
    id: string,
    status: VideoStatus,
    data?: {
      storyScript?: string;
      voiceUrl?: string;
      subtitlesUrl?: string;
      videoUrl?: string;
      thumbnailUrl?: string;
      errorMessage?: string;
      workflowExecutionId?: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<Video> {
    const [video] = await this.db
      .update(videos)
      .set({
        status,
        storyScript: data?.storyScript ?? null,
        voiceUrl: data?.voiceUrl ?? null,
        subtitlesUrl: data?.subtitlesUrl ?? null,
        videoUrl: data?.videoUrl ?? null,
        thumbnailUrl: data?.thumbnailUrl ?? null,
        errorMessage: data?.errorMessage ?? null,
        workflowExecutionId: data?.workflowExecutionId ?? null,
        metadata: data?.metadata ?? null,
        ...(status === VideoStatus.Completed && { completedAt: new Date() }),
      } as any)
      .where(eq(videos.id, id))
      .returning();

    return video;
  }

  /**
   * Delete video
   */
  async delete(id: string, userId: string): Promise<void> {
    const video = await this.findById(id);
    if (!video) {
      throw new NotFoundException(`Video with ID ${id} not found`);
    }

    // Only allow deletion by owner or admin
    if (video.requestedBy !== userId) {
      throw new Error('Unauthorized');
    }

    await this.db.delete(videos).where(eq(videos.id, id));
  }

  // No-op: pipeline is now queue based for MVP.
}
