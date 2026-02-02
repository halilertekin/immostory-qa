import {
  Controller,
  Post,
  Get,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { HiggsfieldService } from './higgsfield.service';
import { GenerateAvatarDto } from './dto';

@ApiTags('higgsfield')
@Controller('higgsfield')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class HiggsfieldController {
  constructor(private readonly higgsfieldService: HiggsfieldService) {}

  @Get('avatars')
  @ApiOperation({ summary: 'Get list of available avatars' })
  @ApiResponse({ status: 200, description: 'List of available avatars' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 503, description: 'Service unavailable' })
  async getAvatars() {
    if (!this.higgsfieldService.isAvailable()) {
      throw new BadRequestException('Higgsfield service is not available');
    }

    try {
      const avatars = await this.higgsfieldService.getAvailableAvatars();
      return { avatars };
    } catch (error: any) {
      throw new BadRequestException(`Failed to fetch avatars: ${error.message}`);
    }
  }

  @Post('avatar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate avatar video from script' })
  @ApiResponse({ status: 200, description: 'Avatar video generated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 503, description: 'Service unavailable' })
  async generateAvatar(@Body() dto: GenerateAvatarDto) {
    if (!this.higgsfieldService.isAvailable()) {
      throw new BadRequestException('Higgsfield service is not available');
    }

    try {
      const result = await this.higgsfieldService.generateAvatarVideo({
        script: dto.script,
        language: dto.language,
        avatarConfig: dto.avatarConfig,
        duration: dto.duration,
      });

      return {
        videoPath: result.videoPath,
        duration: result.duration,
        width: result.width,
        height: result.height,
        format: result.format,
      };
    } catch (error: any) {
      throw new BadRequestException(`Avatar generation failed: ${error.message}`);
    }
  }

  @Post('avatars/custom')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Upload custom avatar image' })
  @ApiResponse({ status: 200, description: 'Custom avatar uploaded successfully' })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 503, description: 'Service unavailable' })
  async uploadCustomAvatar(@Body() body: { image: string; filename: string }) {
    if (!this.higgsfieldService.isAvailable()) {
      throw new BadRequestException('Higgsfield service is not available');
    }

    try {
      // Convert base64 to buffer
      const imageBuffer = Buffer.from(body.image, 'base64');
      const avatarId = await this.higgsfieldService.uploadCustomAvatar(
        imageBuffer,
        body.filename
      );

      return { avatarId };
    } catch (error: any) {
      throw new BadRequestException(`Avatar upload failed: ${error.message}`);
    }
  }
}
