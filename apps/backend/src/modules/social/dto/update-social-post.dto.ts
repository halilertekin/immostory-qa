import { IsOptional, IsString, IsArray, IsDateString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateSocialPostDto {
  @ApiPropertyOptional({
    description: 'Post caption/description',
    example: 'Updated caption for the post',
    maxLength: 2200,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;

  @ApiPropertyOptional({
    description: 'Hashtags for the post',
    example: ['#realestate', '#belgium', '#luxuryhome'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[];

  @ApiPropertyOptional({
    description: 'Scheduled publish time (ISO 8601)',
    example: '2026-01-25T14:00:00Z',
  })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
