import {
  IsString,
  IsEnum,
  IsOptional,
  Min,
  Max,
  MaxLength,
  IsUUID,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VideoStyle, VideoLanguage } from '@dakdak/shared';

export class CreateVideoRequestDto {
  @ApiProperty({ description: 'Listing ID', example: 'uuid' })
  @IsUUID()
  listingId: string;

  @ApiPropertyOptional({
    description: 'Video language',
    enum: VideoLanguage,
    default: 'nl'
  })
  @IsOptional()
  @IsEnum(VideoLanguage)
  language?: VideoLanguage = 'nl';

  @ApiPropertyOptional({
    description: 'Video style',
    enum: VideoStyle,
    default: 'modern'
  })
  @IsOptional()
  @IsEnum(VideoStyle)
  style?: VideoStyle = 'modern';

  @ApiPropertyOptional({
    description: 'Target duration in seconds',
    example: 30,
    minimum: 15,
    maximum: 120
  })
  @IsOptional()
  @Min(15)
  @Max(120)
  duration?: number;
}

export class UpdateVideoRequestDto {
  @ApiPropertyOptional({ description: 'Video language', enum: VideoLanguage })
  @IsOptional()
  @IsEnum(VideoLanguage)
  language?: VideoLanguage;

  @ApiPropertyOptional({ description: 'Video style', enum: VideoStyle })
  @IsOptional()
  @IsEnum(VideoStyle)
  style?: VideoStyle;

  @ApiPropertyOptional({
    description: 'Target duration in seconds',
    minimum: 15,
    maximum: 120
  })
  @IsOptional()
  @Min(15)
  @Max(120)
  duration?: number;
}
