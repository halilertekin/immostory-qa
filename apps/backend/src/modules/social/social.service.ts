import { Injectable, Inject, NotFoundException, ForbiddenException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DATABASE_CONNECTION } from '../../database/database.module';
import { socialPosts, videos } from '@dakdak/database';
import { eq, and, desc, count, sql } from 'drizzle-orm';
import { PostStatus, type SocialPlatform } from '@dakdak/shared';
import type { CreateSocialPostDto, UpdateSocialPostDto } from './dto';
import { QueueService } from '../queue/queue.service';
import {
  InstagramProvider,
  FacebookProvider,
  type PublishMediaOptions,
  type PublishMediaResult,
} from './providers';

export interface PaginationResult<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface PostAnalyticsSummary {
  totalViews: number;
  totalLikes: number;
  totalComments: number;
  totalShares: number;
  totalPosts: number;
  topPost?: {
    id: string;
    platform: SocialPlatform;
    views: number;
    likes: number;
  };
}

export interface PublishOptions {
  immediate?: boolean;
  accessToken?: string;
}

@Injectable()
export class SocialService {
  private readonly logger = new Logger(SocialService.name);
  private readonly instagramProvider: InstagramProvider;
  private readonly facebookProvider: FacebookProvider;

  constructor(
    @Inject(DATABASE_CONNECTION) private readonly db: any,
    private readonly config: ConfigService,
    private readonly queueService: QueueService,
  ) {
    this.instagramProvider = new InstagramProvider();
    this.facebookProvider = new FacebookProvider();
  }

  /**
   * Get user's social posts with pagination
   * Posts are retrieved based on videos requested by the user
   */
  async getUserPosts(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginationResult<any>> {
    const offset = (page - 1) * limit;

    // Get total count
    const [{ value: total }] = await this.db
      .select({ value: count() })
      .from(socialPosts)
      .innerJoin(videos, eq(socialPosts.videoId, videos.id))
      .where(eq(videos.requestedBy, userId));

    const totalNumber = Number(total);
    const totalPages = Math.ceil(totalNumber / limit);

    // Get paginated posts
    const posts = await this.db
      .select({
        id: socialPosts.id,
        videoId: socialPosts.videoId,
        platform: socialPosts.platform,
        postType: socialPosts.postType,
        scheduledAt: socialPosts.scheduledAt,
        publishedAt: socialPosts.publishedAt,
        status: socialPosts.status,
        externalPostId: socialPosts.externalPostId,
        postUrl: socialPosts.postUrl,
        caption: socialPosts.caption,
        hashtags: socialPosts.hashtags,
        analytics: socialPosts.analytics,
        errorMessage: socialPosts.errorMessage,
        createdAt: socialPosts.createdAt,
        updatedAt: socialPosts.updatedAt,
      })
      .from(socialPosts)
      .innerJoin(videos, eq(socialPosts.videoId, videos.id))
      .where(eq(videos.requestedBy, userId))
      .orderBy(desc(socialPosts.createdAt))
      .limit(limit)
      .offset(offset);

    return {
      data: posts,
      meta: {
        page,
        limit,
        total: totalNumber,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  /**
   * Create a new social post for a video
   * User must own the video (requestedBy === userId)
   */
  async createPost(userId: string, dto: CreateSocialPostDto): Promise<any> {
    // Verify video ownership
    const [video] = await this.db
      .select({ id: videos.id, requestedBy: videos.requestedBy })
      .from(videos)
      .where(eq(videos.id, dto.videoId))
      .limit(1);

    if (!video) {
      throw new NotFoundException('Video not found');
    }

    if (video.requestedBy !== userId) {
      throw new ForbiddenException('You can only create posts for your own videos');
    }

    // Create post with draft status
    const [post] = await this.db
      .insert(socialPosts)
      .values({
        videoId: dto.videoId,
        platform: dto.platform,
        postType: dto.postType,
        caption: dto.caption ?? null,
        hashtags: dto.hashtags ?? [],
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        status: PostStatus.Draft,
      } as any)
      .returning();

    return post;
  }

  /**
   * Update an existing social post
   * Only the post owner can update, and only draft posts
   */
  async updatePost(
    postId: string,
    userId: string,
    dto: UpdateSocialPostDto,
  ): Promise<any> {
    // Get post with video ownership info
    const [postWithOwner] = await this.db
      .select({
        id: socialPosts.id,
        videoId: socialPosts.videoId,
        status: socialPosts.status,
        requestedBy: videos.requestedBy,
      })
      .from(socialPosts)
      .innerJoin(videos, eq(socialPosts.videoId, videos.id))
      .where(eq(socialPosts.id, postId))
      .limit(1);

    if (!postWithOwner) {
      throw new NotFoundException('Post not found');
    }

    if (postWithOwner.requestedBy !== userId) {
      throw new ForbiddenException('You can only update your own posts');
    }

    if (postWithOwner.status !== PostStatus.Draft) {
      throw new ForbiddenException('Only draft posts can be updated');
    }

    // Build update object with only provided fields
    const updateData: any = {};
    if (dto.caption !== undefined) updateData.caption = dto.caption;
    if (dto.hashtags !== undefined) updateData.hashtags = dto.hashtags;
    if (dto.scheduledAt !== undefined) {
      updateData.scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    }

    const [updated] = await this.db
      .update(socialPosts)
      .set(updateData)
      .where(eq(socialPosts.id, postId))
      .returning();

    return updated;
  }

  /**
   * Delete a social post
   * Only the post owner can delete, and only draft posts
   */
  async deletePost(postId: string, userId: string): Promise<void> {
    // Get post with video ownership info
    const [postWithOwner] = await this.db
      .select({
        id: socialPosts.id,
        status: socialPosts.status,
        requestedBy: videos.requestedBy,
      })
      .from(socialPosts)
      .innerJoin(videos, eq(socialPosts.videoId, videos.id))
      .where(eq(socialPosts.id, postId))
      .limit(1);

    if (!postWithOwner) {
      throw new NotFoundException('Post not found');
    }

    if (postWithOwner.requestedBy !== userId) {
      throw new ForbiddenException('You can only delete your own posts');
    }

    if (postWithOwner.status !== PostStatus.Draft) {
      throw new ForbiddenException('Only draft posts can be deleted');
    }

    await this.db.delete(socialPosts).where(eq(socialPosts.id, postId));
  }

  /**
   * Publish a post immediately or schedule it
   * Sets status to 'publishing' or 'scheduled'
   * Publishes to RabbitMQ for n8n workflow processing
   */
  async publishPost(
    postId: string,
    userId: string,
    scheduledAt?: Date,
    options?: PublishOptions,
  ): Promise<any> {
    // Get post with video ownership info
    const [postWithOwner] = await this.db
      .select({
        id: socialPosts.id,
        status: socialPosts.status,
        requestedBy: videos.requestedBy,
        platform: socialPosts.platform,
        caption: socialPosts.caption,
        hashtags: socialPosts.hashtags,
        videoId: socialPosts.videoId,
      })
      .from(socialPosts)
      .innerJoin(videos, eq(socialPosts.videoId, videos.id))
      .where(eq(socialPosts.id, postId))
      .limit(1);

    if (!postWithOwner) {
      throw new NotFoundException('Post not found');
    }

    if (postWithOwner.requestedBy !== userId) {
      throw new ForbiddenException('You can only publish your own posts');
    }

    const newStatus = scheduledAt ? PostStatus.Scheduled : PostStatus.Publishing;

    const [updated] = await this.db
      .update(socialPosts)
      .set({
        status: newStatus,
        scheduledAt: scheduledAt ?? null,
      } as any)
      .where(eq(socialPosts.id, postId))
      .returning();

    // If immediate publishing and access token provided, publish directly
    if (!scheduledAt && options?.immediate && options?.accessToken) {
      this.logger.log(`Immediately publishing post ${postId} to ${postWithOwner.platform}`);
      await this.publishToPlatform(postId, options.accessToken);
    } else {
      // Publish to RabbitMQ for n8n workflow processing
      const published = await this.queueService.publishSocial(postId, {
        userId,
        platform: postWithOwner.platform,
        scheduledAt: scheduledAt?.toISOString(),
      });

      if (!published) {
        this.logger.warn(`Failed to publish post ${postId} to RabbitMQ`);
      } else {
        this.logger.log(`Published post ${postId} to RabbitMQ queue`);
      }
    }

    return updated;
  }

  /**
   * Publish post directly to social media platform
   * Uses Instagram/Facebook providers to publish content
   */
  async publishToPlatform(
    postId: string,
    accessToken: string,
  ): Promise<PublishMediaResult> {
    // Get post with video URL
    const [post] = await this.db
      .select({
        id: socialPosts.id,
        platform: socialPosts.platform,
        caption: socialPosts.caption,
        hashtags: socialPosts.hashtags,
        videoUrl: videos.videoUrl,
      })
      .from(socialPosts)
      .innerJoin(videos, eq(socialPosts.videoId, videos.id))
      .where(eq(socialPosts.id, postId))
      .limit(1);

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    if (!post.videoUrl) {
      throw new NotFoundException('Video URL not found');
    }

    const options: PublishMediaOptions = {
      videoUrl: post.videoUrl,
      caption: post.caption || '',
      hashtags: post.hashtags as string[] || [],
      accessToken,
    };

    let result: PublishMediaResult;

    // Select provider based on platform
    switch (post.platform) {
      case 'instagram':
        result = await this.instagramProvider.publishMedia(options);
        break;
      case 'facebook':
        result = await this.facebookProvider.publishMedia(options);
        break;
      default:
        throw new NotFoundException(`Unsupported platform: ${post.platform}`);
    }

    // Update post with result
    if (result.status === 'published') {
      await this.updatePostStatus(postId, PostStatus.Published, {
        postUrl: result.postUrl,
        externalPostId: result.postId,
      });
      this.logger.log(`Successfully published post ${postId} to ${post.platform}`);
    } else {
      await this.updatePostStatus(postId, PostStatus.Failed, {
        errorMessage: result.error || 'Unknown error',
      });
      this.logger.error(`Failed to publish post ${postId} to ${post.platform}: ${result.error}`);
    }

    return result;
  }

  /**
   * Get analytics summary for user's published posts
   * Aggregates views, likes, comments across all posts
   */
  async getAnalytics(userId: string): Promise<PostAnalyticsSummary> {
    // Get all published posts for user with analytics
    const posts = await this.db
      .select({
        id: socialPosts.id,
        platform: socialPosts.platform,
        analytics: socialPosts.analytics,
      })
      .from(socialPosts)
      .innerJoin(videos, eq(socialPosts.videoId, videos.id))
      .where(
        and(
          eq(videos.requestedBy, userId),
          eq(socialPosts.status, PostStatus.Published),
        ),
      );

    // Aggregate analytics
    let totalViews = 0;
    let totalLikes = 0;
    let totalComments = 0;
    let totalShares = 0;
    let topPost: {
      id: string;
      platform: SocialPlatform;
      views: number;
      likes: number;
    } | null = null;

    for (const post of posts) {
      const analytics = post.analytics as any;
      const views = analytics?.views ?? 0;
      const likes = analytics?.likes ?? 0;
      const comments = analytics?.comments ?? 0;
      const shares = analytics?.shares ?? 0;

      totalViews += views;
      totalLikes += likes;
      totalComments += comments;
      totalShares += shares;

      // Track top post by views
      if (!topPost || views > topPost.views) {
        topPost = {
          id: post.id,
          platform: post.platform as SocialPlatform,
          views,
          likes,
        };
      }
    }

    return {
      totalViews,
      totalLikes,
      totalComments,
      totalShares,
      totalPosts: posts.length,
      topPost: topPost ?? undefined,
    };
  }

  /**
   * Update post status (for n8n webhooks)
   * Already implemented - keeping for reference
   */
  async updatePostStatus(
    postId: string,
    status: PostStatus,
    data?: {
      postUrl?: string;
      externalPostId?: string;
      errorMessage?: string;
    },
  ): Promise<void> {
    await this.db
      .update(socialPosts)
      .set({
        status,
        postUrl: data?.postUrl ?? null,
        externalPostId: data?.externalPostId ?? null,
        errorMessage: data?.errorMessage ?? null,
        ...(status === PostStatus.Published && { publishedAt: new Date() }),
      } as any)
      .where(eq(socialPosts.id, postId));
  }

  /**
   * Get OAuth authorization URL for a platform
   */
  async getAuthUrl(platform: SocialPlatform): Promise<{ url: string; state: string }> {
    const clientId = this.config.get<string>(
      platform === 'instagram' ? 'INSTAGRAM_CLIENT_ID' : 'FACEBOOK_CLIENT_ID',
    );
    const redirectUri = this.config.get<string>(
      `${platform.toUpperCase()}_REDIRECT_URI`,
    );
    const state = this.generateState();

    const scopes = platform === 'instagram'
      ? ['instagram_basic', 'instagram_content_publish', 'pages_show_list']
      : ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'pages_manage_engagement'];

    const config = {
      clientId: clientId || '',
      clientSecret: '', // Not needed for auth URL
      redirectUri: redirectUri || '',
      scopes,
    };

    const provider = platform === 'instagram'
      ? this.instagramProvider
      : this.facebookProvider;

    return provider.getAuthUrl(config, state);
  }

  /**
   * Exchange authorization code for access token
   */
  async exchangeCodeForToken(
    platform: SocialPlatform,
    code: string,
  ): Promise<{ accessToken: string; expiresIn: number; userId?: string }> {
    const clientId = this.config.get<string>(
      platform === 'instagram' ? 'INSTAGRAM_CLIENT_ID' : 'FACEBOOK_CLIENT_ID',
    );
    const clientSecret = this.config.get<string>(
      platform === 'instagram' ? 'INSTAGRAM_CLIENT_SECRET' : 'FACEBOOK_CLIENT_SECRET',
    );
    const redirectUri = this.config.get<string>(
      `${platform.toUpperCase()}_REDIRECT_URI`,
    );

    const config = {
      clientId: clientId || '',
      clientSecret: clientSecret || '',
      redirectUri: redirectUri || '',
      scopes: [],
    };

    const provider = platform === 'instagram'
      ? this.instagramProvider
      : this.facebookProvider;

    return provider.getAccessToken(code, config);
  }

  /**
   * Get Facebook Pages for a user
   */
  async getFacebookPages(userAccessToken: string): Promise<
    Array<{
      id: string;
      name: string;
      category: string;
      accessToken: string;
    }>
  > {
    return this.facebookProvider.getUserPages(userAccessToken);
  }

  /**
   * Validate access token
   */
  async validateAccessToken(platform: SocialPlatform, accessToken: string): Promise<boolean> {
    const provider = platform === 'instagram'
      ? this.instagramProvider
      : this.facebookProvider;

    return provider.validateAccessToken ? provider.validateAccessToken(accessToken) : true;
  }

  /**
   * Generate random state for OAuth flow
   */
  private generateState(): string {
    return Math.random().toString(36).substring(2, 15) +
           Math.random().toString(36).substring(2, 15);
  }
}
