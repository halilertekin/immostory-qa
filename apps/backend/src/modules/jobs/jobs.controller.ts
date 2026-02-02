import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { JobsService } from './jobs.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateJobDto, JobWebhookDto, PreviewJobDto, ApproveJobDto, CreateFromListingDto } from './dto';
import { Public } from '../../common/decorators/public.decorator';
import { WebhookHmacGuard, IpWhitelistGuard, RolesGuard } from '../../common/guards';
import { JobStatus, UserRole } from '@dakdak/shared';
import { Roles } from '../../common/decorators/roles.decorator';
import { StorageSignedUrlService } from '../storage/storage-signed-url.service';

@ApiTags('jobs')
@Controller('jobs')
export class JobsController {
  constructor(
    private readonly jobsService: JobsService,
    private readonly config: ConfigService,
    private readonly signedUrlService: StorageSignedUrlService,
  ) { }

  @Post('preview')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Preview a listing URL - scrape and return data for approval' })
  @ApiResponse({ status: 201, description: 'Preview data returned' })
  @ApiResponse({ status: 400, description: 'Invalid URL or unsupported source' })
  @ApiResponse({ status: 429, description: 'Daily job limit reached' })
  async previewJob(
    @CurrentUser('sub') userId: string,
    @Body() dto: PreviewJobDto,
  ) {
    return this.jobsService.previewJob(userId, dto);
  }

  @Post(':id/approve')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Job ID' })
  @ApiOperation({ summary: 'Approve previewed job and start video generation' })
  @ApiResponse({ status: 200, description: 'Job approved, video generation started' })
  @ApiResponse({ status: 400, description: 'Job not in awaiting approval state' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async approveJob(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
    @Body() dto: ApproveJobDto,
  ) {
    const job = await this.jobsService.approveJob(userId, id, dto);
    return this.toResponse(job);
  }

  @Post(':id/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Job ID' })
  @ApiOperation({ summary: 'Cancel a pending or awaiting approval job' })
  @ApiResponse({ status: 200, description: 'Job cancelled' })
  @ApiResponse({ status: 400, description: 'Job cannot be cancelled in current state' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async cancelJob(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
  ) {
    const job = await this.jobsService.cancelJob(userId, id);
    return this.toResponse(job);
  }

  @Post(':id/retry')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Job ID' })
  @ApiOperation({ summary: 'Retry a failed job' })
  @ApiResponse({ status: 200, description: 'Job retried' })
  @ApiResponse({ status: 400, description: 'Job cannot be retried' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async retryJob(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
  ) {
    const job = await this.jobsService.retryJob(id);
    if (!job) throw new NotFoundException('Job not found or cannot be retried');
    return this.toResponse(job);
  }

  @Post(':id/delete')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Job ID' })
  @ApiOperation({ summary: 'Delete a job and its associated files' })
  @ApiResponse({ status: 200, description: 'Job deleted' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async deleteJob(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
  ) {
    await this.jobsService.deleteJob(userId, id);
    return { success: true };
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create video job from listing URL (legacy - use preview/approve flow)' })
  @ApiResponse({ status: 201, description: 'Job created' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 429, description: 'Daily job limit reached' })
  async createJob(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateJobDto,
  ) {
    const job = await this.jobsService.createJob(userId, dto);
    return this.toResponse(job);
  }

  @Post('from-listing')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create video job from existing listing (no re-scraping)' })
  @ApiResponse({ status: 201, description: 'Job created and ready for approval' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 404, description: 'Listing not found' })
  @ApiResponse({ status: 429, description: 'Daily job limit reached' })
  async createJobFromListing(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateFromListingDto,
  ) {
    const job = await this.jobsService.createJobFromListing(userId, dto);
    return this.toResponse(job);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List user jobs' })
  @ApiResponse({ status: 200, description: 'List of jobs' })
  async getJobs(@CurrentUser('sub') userId: string) {
    const jobs = await this.jobsService.getJobs(userId);
    return { data: jobs.map(job => this.toResponse(job)) };
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiParam({ name: 'id', description: 'Job ID' })
  @ApiOperation({ summary: 'Get job status and delivery URL' })
  @ApiResponse({ status: 200, description: 'Job details' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async getJob(
    @CurrentUser('sub') userId: string,
    @Param('id') id: string,
  ) {
    const job = await this.jobsService.getJob(userId, id);
    return this.toResponse(job);
  }

  @Post('cleanup/expired')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cleanup expired signed URLs (Admin only)' })
  @ApiResponse({ status: 200, description: 'Cleanup completed' })
  async cleanupExpired() {
    return this.jobsService.cleanupExpired();
  }

  @Get('admin/stuck')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List stuck jobs (Admin only)' })
  @ApiResponse({ status: 200, description: 'List of stuck jobs' })
  async getStuckJobs(@Query('limit') limit?: string) {
    const jobs = await this.jobsService.getStuckJobs(Number(limit) || 50);
    return { data: jobs.map((job) => this.toResponse(job)) };
  }

  @Get('admin/expired')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List jobs with expired signed URLs (Admin only)' })
  @ApiResponse({ status: 200, description: 'List of jobs with expired signed URLs' })
  async getExpiredJobs(@Query('limit') limit?: string) {
    const jobs = await this.jobsService.getExpiredJobs(Number(limit) || 50);
    return { data: jobs.map((job) => this.toResponse(job)) };
  }

  @Post('cleanup/stuck')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cleanup stuck jobs older than 1 hour (Admin only)' })
  @ApiResponse({ status: 200, description: 'Cleanup completed' })
  async cleanupStuck() {
    return this.jobsService.cleanupStuckJobs();
  }

  @Get('admin/health')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get system health metrics (Admin only)' })
  @ApiResponse({ status: 200, description: 'Health metrics returned' })
  async getHealthMetrics() {
    return this.jobsService.getHealthMetrics();
  }

  @Post('admin/health/check')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Trigger immediate health check (Admin only)' })
  @ApiResponse({ status: 200, description: 'Health check completed' })
  async performHealthCheck() {
    return this.jobsService.performHealthCheck();
  }

  @Post('webhooks/update')
  @Public()
  @UseGuards(WebhookHmacGuard, IpWhitelistGuard)
  @ApiOperation({ summary: 'Webhook: Job status update (Internal)' })
  @ApiResponse({ status: 200, description: 'Update processed' })
  async jobUpdate(@Body() dto: JobWebhookDto) {
    await this.jobsService.updateFromWebhook(dto.data as any);
    return { success: true };
  }

  private toResponse(job: any) {
    const ttlSeconds = Math.max(
      60,
      (this.config.get<number>('jobs.signedUrlTtlHours', 24) || 24) * 3600,
    );

    const isInternalKey = (value: string) =>
      value.startsWith('videos/') || value.startsWith('thumbnails/');

    const isSignedProxyUrl = (value: string) =>
      value.includes('/api/storage/file/') && value.includes('expires=') && value.includes('token=');

    const extractKeyFromMinioUrl = (value: string): string | null => {
      try {
        const bucket = this.config.get<string>('storage.bucket') || 'immostory';
        const u = new URL(value);
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts.length < 2) return null;
        if (parts[0] !== bucket) return null;
        return parts.slice(1).join('/');
      } catch {
        return null;
      }
    };

    const computeSignedProxyUrl = (key: string) =>
      this.signedUrlService.createSignedFileUrl(key, ttlSeconds);

    const signedUrl = (() => {
      if (!job.signedUrl || typeof job.signedUrl !== 'string') return null;

      // Preferred: DB stores internal key (never MinIO URL, never signed URL).
      if (isInternalKey(job.signedUrl)) {
        return computeSignedProxyUrl(job.signedUrl);
      }

      // Backward compat: cached signed proxy URL in DB
      if (isSignedProxyUrl(job.signedUrl) && job.signedUrlExpiresAt) {
        return job.signedUrlExpiresAt > new Date()
          ? { url: job.signedUrl, expiresAt: job.signedUrlExpiresAt }
          : null;
      }

      // Backward compat: raw MinIO URL accidentally stored in DB (never return it to clients)
      if (job.signedUrl.startsWith('http')) {
        const key = extractKeyFromMinioUrl(job.signedUrl);
        return key ? computeSignedProxyUrl(key) : null;
      }

      return null;
    })();

    const metadata =
      typeof job.metadata === 'string'
        ? (() => {
            try {
              return JSON.parse(job.metadata) as Record<string, any>;
            } catch {
              return {};
            }
          })()
        : ((job.metadata ?? {}) as Record<string, any>);

    const timings = metadata?.timings as
      | {
        scrapeStartedAtMs?: number;
        scrapeCompletedAtMs?: number;
        generationStartedAtMs?: number;
        generationCompletedAtMs?: number;
      }
      | undefined;

    const metrics = timings
      ? {
        scrapeDurationMs:
          typeof timings.scrapeStartedAtMs === 'number' &&
            typeof timings.scrapeCompletedAtMs === 'number'
            ? timings.scrapeCompletedAtMs - timings.scrapeStartedAtMs
            : null,
        generationDurationMs:
          typeof timings.generationStartedAtMs === 'number' &&
            typeof timings.generationCompletedAtMs === 'number'
            ? timings.generationCompletedAtMs - timings.generationStartedAtMs
            : null,
        totalDurationMs:
          job.createdAt && job.completedAt
            ? job.completedAt.getTime() - job.createdAt.getTime()
            : null,
      }
      : null;

    return {
      ...job,
      metadata,
      // videoUrl should be a playable URL (never an internal key, never a raw MinIO endpoint)
      videoUrl: signedUrl?.url ?? null,
      signedUrl: signedUrl?.url ?? null,
      signedUrlExpiresAt: signedUrl?.expiresAt ?? null,
      progress: metadata?.progress ?? null,
      stage: metadata?.stage ?? null,
      progressMessage: metadata?.message ?? null,
      lastProgressAtMs: metadata?.lastProgressAtMs ?? null,
      lastProgressAt:
        typeof metadata?.lastProgressAtMs === 'number'
          ? new Date(metadata.lastProgressAtMs)
          : null,
      metrics,
    };
  }
}
