import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { VideosService } from './videos.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateVideoRequestDto } from './dto';
import { VideoStatus } from '@dakdak/shared';

@ApiTags('videos')
@Controller('videos')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class VideosController {
  constructor(private readonly videosService: VideosService) {}

  @Post('request')
  @ApiOperation({ summary: 'Request a new video generation' })
  @ApiResponse({ status: 201, description: 'Video request created' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 404, description: 'Listing not found' })
  async requestVideo(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateVideoRequestDto,
  ) {
    return this.videosService.requestVideo(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get user videos' })
  @ApiResponse({ status: 200, description: 'Paginated video list' })
  async getUserVideos(
    @CurrentUser('sub') userId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.videosService.getUserVideos(
      userId,
      Number(page),
      Number(limit),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get video by ID' })
  @ApiParam({ name: 'id', description: 'Video ID' })
  @ApiResponse({ status: 200, description: 'Video details' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async findOne(@Param('id') id: string) {
    const video = await this.videosService.findById(id);
    if (!video) {
      throw new Error('Video not found');
    }
    return video;
  }

  @Get(':id/status')
  @ApiOperation({ summary: 'Get video generation status' })
  @ApiParam({ name: 'id', description: 'Video ID' })
  @ApiResponse({ status: 200, description: 'Current status' })
  async getStatus(@Param('id') id: string) {
    const video = await this.videosService.findById(id);
    if (!video) {
      throw new Error('Video not found');
    }
    return {
      id: video.id,
      status: video.status,
      progress: this.calculateProgress(video.status),
      videoUrl: video.videoUrl,
      thumbnailUrl: video.thumbnailUrl,
      errorMessage: video.errorMessage,
    };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete video' })
  @ApiParam({ name: 'id', description: 'Video ID' })
  @ApiResponse({ status: 204, description: 'Video deleted' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Video not found' })
  async delete(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.videosService.delete(id, userId);
  }

  private calculateProgress(status: VideoStatus): number {
    const statusMap: Record<VideoStatus, number> = {
      [VideoStatus.Pending]: 0,
      [VideoStatus.GeneratingStory]: 10,
      [VideoStatus.GeneratingVoice]: 30,
      [VideoStatus.GeneratingSubtitles]: 50,
      [VideoStatus.ComposingAssets]: 60,
      [VideoStatus.RenderingVideo]: 80,
      [VideoStatus.Uploading]: 90,
      [VideoStatus.Completed]: 100,
      [VideoStatus.Failed]: 0,
    };
    return statusMap[status] || 0;
  }
}
