import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { SocialService } from './social.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { CreateSocialPostDto, UpdateSocialPostDto } from './dto';
import { SocialPlatform } from '@dakdak/shared';

@ApiTags('social')
@Controller('social')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class SocialController {
  constructor(private readonly socialService: SocialService) {}

  @Get('posts')
  @ApiOperation({ summary: "Get user's social posts with pagination" })
  @ApiResponse({ status: 200, description: 'Posts list retrieved successfully' })
  async getPosts(
    @CurrentUser('sub') userId: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.socialService.getUserPosts(
      userId,
      pagination.page,
      pagination.limit,
    );
  }

  @Post('posts')
  @ApiOperation({ summary: 'Create a new social post (draft status)' })
  @ApiResponse({ status: 201, description: 'Post created successfully' })
  async createPost(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateSocialPostDto,
  ) {
    return this.socialService.createPost(userId, dto);
  }

  @Put('posts/:id')
  @ApiOperation({ summary: 'Update a draft social post' })
  @ApiResponse({ status: 200, description: 'Post updated successfully' })
  async updatePost(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
    @Body() dto: UpdateSocialPostDto,
  ) {
    return this.socialService.updatePost(id, userId, dto);
  }

  @Delete('posts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a draft social post' })
  @ApiResponse({ status: 204, description: 'Post deleted successfully' })
  async deletePost(@CurrentUser('sub') userId: string, @Param('id') id: string) {
    return this.socialService.deletePost(id, userId);
  }

  @Post('posts/:id/publish')
  @ApiOperation({
    summary: 'Publish a post immediately or schedule it',
    description: 'Publishes the post immediately if no scheduledAt is provided, otherwise schedules it for the specified time',
  })
  @ApiQuery({
    name: 'scheduledAt',
    required: false,
    description: 'ISO 8601 datetime to schedule the post',
    example: '2026-01-25T14:00:00Z',
  })
  @ApiQuery({
    name: 'immediate',
    required: false,
    description: 'Publish immediately (bypass queue) - requires accessToken in body',
    example: 'false',
  })
  @ApiResponse({ status: 200, description: 'Post published/scheduled successfully' })
  async publishPost(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
    @Query('scheduledAt') scheduledAt?: string,
    @Query('immediate') immediate?: string,
    @Body() body?: { accessToken?: string },
  ) {
    const scheduledDate = scheduledAt ? new Date(scheduledAt) : undefined;
    const options = {
      immediate: immediate === 'true',
      accessToken: body?.accessToken,
    };
    return this.socialService.publishPost(id, userId, scheduledDate, options);
  }

  @Get('analytics')
  @ApiOperation({ summary: "Get user's social media analytics summary" })
  @ApiResponse({
    status: 200,
    description: 'Analytics summary including views, likes, comments, shares',
  })
  async getAnalytics(@CurrentUser('sub') userId: string) {
    return this.socialService.getAnalytics(userId);
  }

  // ========== OAuth Endpoints ==========

  @Get('auth/:platform/url')
  @ApiOperation({
    summary: 'Get OAuth authorization URL for a platform',
    description: 'Returns the OAuth URL to redirect user to for authorization',
  })
  @ApiResponse({ status: 200, description: 'Authorization URL generated successfully' })
  async getAuthUrl(
    @Param('platform') platform: SocialPlatform,
  ) {
    return this.socialService.getAuthUrl(platform);
  }

  @Post('auth/:platform/callback')
  @ApiOperation({
    summary: 'Exchange authorization code for access token',
    description: 'Called after OAuth redirect to exchange code for access token',
  })
  @ApiResponse({ status: 200, description: 'Access token obtained successfully' })
  async exchangeCodeForToken(
    @Param('platform') platform: SocialPlatform,
    @Body() body: { code: string },
  ) {
    return this.socialService.exchangeCodeForToken(platform, body.code);
  }

  @Get('auth/facebook/pages')
  @ApiOperation({
    summary: 'Get user Facebook Pages',
    description: 'Returns list of Facebook Pages with their access tokens',
  })
  @ApiResponse({ status: 200, description: 'Facebook Pages retrieved successfully' })
  async getFacebookPages(
    @Query('accessToken') accessToken: string,
  ) {
    return this.socialService.getFacebookPages(accessToken);
  }

  @Post('auth/:platform/validate')
  @ApiOperation({
    summary: 'Validate access token',
    description: 'Check if an access token is still valid',
  })
  @ApiResponse({ status: 200, description: 'Token validation result' })
  async validateAccessToken(
    @Param('platform') platform: SocialPlatform,
    @Body() body: { accessToken: string },
  ) {
    const isValid = await this.socialService.validateAccessToken(platform, body.accessToken);
    return { valid: isValid };
  }

  // ========== Webhook Endpoints (for n8n) ==========

  @Post('webhook/publish-complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Webhook: Publish complete notification',
    description: 'Called by n8n workflow when publishing is complete',
  })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  async publishCompleteWebhook(@Body() body: {
    postId: string;
    status: 'published' | 'failed';
    postUrl?: string;
    externalPostId?: string;
    error?: string;
  }) {
    // TODO: Add webhook signature verification
    const { PostStatus } = await import('@dakdak/shared');
    await this.socialService.updatePostStatus(
      body.postId,
      body.status === 'published' ? PostStatus.Published : PostStatus.Failed,
      {
        postUrl: body.postUrl,
        externalPostId: body.externalPostId,
        errorMessage: body.error,
      },
    );
    return { success: true };
  }
}
