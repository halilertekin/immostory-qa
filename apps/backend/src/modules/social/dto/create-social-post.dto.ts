import { IsUUID, IsEnum, IsOptional, IsString, IsArray, IsDateString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SocialPlatform, PostType } from '@dakdak/shared';

export class CreateSocialPostDto {
  @ApiProperty({
    description: 'Video ID to create social post for',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID()
  videoId: string;

  @ApiProperty({
    description: 'Social media platform',
    enum: SocialPlatform,
    example: SocialPlatform.Instagram,
  })
  @IsEnum(SocialPlatform)
  platform: SocialPlatform;

  @ApiProperty({
    description: 'Type of post to create',
    enum: PostType,
    example: PostType.Reel,
  })
  @IsEnum(PostType)
  postType: PostType;

  @ApiPropertyOptional({
    description: 'Post caption/description',
    example: 'Check out this amazing property!',
    maxLength: 2200,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;

  @ApiPropertyOptional({
    description: 'Hashtags for the post',
    example: ['#realestate', '#belgium', '#homeforsale'],
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[];

  @ApiPropertyOptional({
    description: 'Scheduled publish time (ISO 8601)',
    example: '2026-01-23T10:00:00Z',
  })
  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
