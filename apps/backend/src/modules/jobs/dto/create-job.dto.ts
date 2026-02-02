import { IsBoolean, IsEnum, IsOptional, IsString, IsUrl, IsInt, Min, Max } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VideoLanguage, VideoStyle } from '@dakdak/shared';

export class CreateJobDto {
  @ApiProperty({ description: 'Listing URL (immoweb, immoscoop, zimmo, swevers)' })
  @IsUrl({ require_protocol: true })
  url: string;

  @ApiProperty({ description: 'User attestation for content usage' })
  @IsBoolean()
  attested: boolean;

  @ApiPropertyOptional({ enum: VideoLanguage, description: 'Video language (NL/EN)' })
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
}
