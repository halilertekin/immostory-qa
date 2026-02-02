import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class JobWebhookDto {
  @ApiProperty({ description: 'Event type' })
  @IsString()
  event: string;

  @ApiProperty({ description: 'Timestamp' })
  @IsString()
  timestamp: string;

  @ApiProperty({ description: 'Payload data' })
  data: Record<string, unknown>;
}
