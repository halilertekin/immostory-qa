import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, IsInt, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VideoLanguage, VideoStyle } from '@dakdak/shared';

/**
 * DTO for creating a video job directly from an existing listing
 * This bypasses the preview step and reuses already-scraped listing data
 */
export class CreateFromListingDto {
  @ApiProperty({ description: 'Listing ID from database' })
  @IsUUID()
  listingId: string;

  @ApiProperty({ description: 'User attestation for content usage' })
  @IsBoolean()
  attested: boolean;

  @ApiPropertyOptional({ enum: VideoLanguage, description: 'Video language (NL/FR/EN)' })
  @IsOptional()
  @IsEnum(VideoLanguage)
  language?: VideoLanguage;

  @ApiPropertyOptional({ enum: VideoStyle, description: 'Video style' })
  @IsOptional()
  @IsEnum(VideoStyle)
  style?: VideoStyle;

  @ApiPropertyOptional({ description: 'Target duration in seconds (30-60)' })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(60)
  duration?: number;

  @ApiPropertyOptional({ description: 'Voice ID for TTS' })
  @IsOptional()
  @IsString()
  voiceId?: string;

  @ApiPropertyOptional({ description: 'Render engine (ffmpeg or remotion)' })
  @IsOptional()
  @IsString()
  renderEngine?: 'ffmpeg' | 'remotion';

  @ApiPropertyOptional({ description: 'Music ID for background music' })
  @IsOptional()
  @IsString()
  musicId?: string;

  @ApiPropertyOptional({ description: 'Music volume (0-100)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  musicVolume?: number;

  @ApiPropertyOptional({
    description: 'Avatar configuration for presenter overlay',
    type: 'object',
    nullable: true
  })
  @IsOptional()
  avatar?: {
    enabled: boolean;
    provider?: 'heygen' | 'higgsfield' | 'falai' | 'klingai' | 'replicate';
    avatarId?: string;
    customAvatarImage?: string;
    position?: 'left' | 'right';
    scale?: number;
  };
}
