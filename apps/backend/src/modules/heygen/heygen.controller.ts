import { Controller, Get, Post, Body, UseGuards, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { HeyGenService, HeyGenAvatar, HeyGenVoice } from './heygen.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { HeyGenWebhookDto } from './dto/heygen-webhook.dto';

@ApiTags('heygen')
@Controller('heygen')
export class HeyGenController {
  private readonly logger = new Logger(HeyGenController.name);

  constructor(private readonly heygenService: HeyGenService) {}

  @Get('avatars')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get available HeyGen avatars' })
  @ApiResponse({ status: 200, description: 'List of available avatars' })
  async getAvatars(): Promise<{ avatars: HeyGenAvatar[] }> {
    const avatars = await this.heygenService.getAvailableAvatars();
    return { avatars };
  }

  @Get('voices')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get available HeyGen voices' })
  @ApiResponse({ status: 200, description: 'List of available voices' })
  async getVoices(): Promise<{ voices: HeyGenVoice[] }> {
    const voices = await this.heygenService.getAvailableVoices();
    return { voices };
  }

  @Get('status')
  @ApiOperation({ summary: 'Check HeyGen service status' })
  @ApiResponse({ status: 200, description: 'Service status' })
  async getStatus(): Promise<{ available: boolean; message: string }> {
    const available = this.heygenService.isAvailable();
    return {
      available,
      message: available ? 'HeyGen service is available' : 'HeyGen service is not configured',
    };
  }

  @Post('webhooks/complete')
  @ApiOperation({ summary: 'HeyGen video completion webhook' })
  @ApiResponse({ status: 200, description: 'Webhook processed' })
  async handleWebhook(@Body() payload: HeyGenWebhookDto): Promise<{ success: boolean }> {
    this.logger.log(`HeyGen webhook received: ${payload.event_type}`);
    await this.heygenService.handleWebhook(payload);
    return { success: true };
  }
}
