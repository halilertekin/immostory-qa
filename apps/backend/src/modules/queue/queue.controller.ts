import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { QueueService } from './queue.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@dakdak/shared';

@ApiTags('queue')
@Controller('queue')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.Admin)
@ApiBearerAuth()
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @Post('video')
  @ApiOperation({ summary: 'Queue video generation job (Admin only)' })
  @ApiResponse({ status: 200, description: 'Job queued' })
  async queueVideo(@Body() dto: { videoId: string }) {
    const success = await this.queueService.publishVideo(dto.videoId, {});
    return { success, message: success ? 'Job queued' : 'Failed to queue job' };
  }

  @Post('social')
  @ApiOperation({ summary: 'Queue social publishing job (Admin only)' })
  @ApiResponse({ status: 200, description: 'Job queued' })
  async queueSocial(@Body() dto: { postId: string }) {
    const success = await this.queueService.publishSocial(dto.postId, {});
    return { success, message: success ? 'Job queued' : 'Failed to queue job' };
  }

  @Post('scrape')
  @ApiOperation({ summary: 'Queue scrape job (Admin only)' })
  @ApiResponse({ status: 200, description: 'Job queued' })
  async queueScrape(@Body() dto: { source: string }) {
    const success = await this.queueService.publishScrape(dto.source, {});
    return { success, message: success ? 'Job queued' : 'Failed to queue job' };
  }
}
