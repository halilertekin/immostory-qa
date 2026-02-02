import {
  IsEnum,
  IsOptional,
  IsString,
  IsArray,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ListingSource } from '@dakdak/shared';

export class TriggerScrapeDto {
  @ApiPropertyOptional({
    description: 'Specific sources to scrape',
    enum: ListingSource,
    isArray: true
  })
  @IsOptional()
  @IsArray()
  @IsEnum(ListingSource, { each: true })
  sources?: ListingSource[];
}

export class TriggerVideoDto {
  @ApiProperty({ description: 'Video ID' })
  @IsString()
  videoId: string;
}

export class TriggerPublishDto {
  @ApiProperty({ description: 'Post ID' })
  @IsString()
  postId: string;
}

export class WebhookCallbackDto {
  @ApiProperty({ description: 'Event type' })
  @IsString()
  event: string;

  @ApiProperty({ description: 'Timestamp' })
  @IsString()
  timestamp: string;

  @ApiProperty({ description: 'Payload data' })
  data: Record<string, unknown>;
}
