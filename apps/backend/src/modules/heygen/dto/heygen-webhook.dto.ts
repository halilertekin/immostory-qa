import { IsString, IsOptional, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class HeyGenWebhookDto {
  @ApiProperty({ description: 'Event type', example: 'video.completed' })
  @IsString()
  event_type: string;

  @ApiProperty({ description: 'Video ID', example: 'abc123' })
  @IsString()
  video_id: string;

  @ApiPropertyOptional({ description: 'Video status', example: 'completed' })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({ description: 'Video URL when completed' })
  @IsString()
  @IsOptional()
  video_url?: string;

  @ApiPropertyOptional({ description: 'Error message if failed' })
  @IsString()
  @IsOptional()
  error?: string;

  @ApiPropertyOptional({ description: 'Callback ID sent during creation' })
  @IsString()
  @IsOptional()
  callback_id?: string;

  @ApiPropertyOptional({ description: 'Additional metadata' })
  @IsObject()
  @IsOptional()
  metadata?: Record<string, unknown>;
}
