import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationPreference } from '@dakdak/shared';

export class UpdatePreferencesDto {
  @ApiPropertyOptional({
    description: 'Email notifications enabled',
    example: true
  })
  @IsOptional()
  @IsBoolean()
  emailNotifications?: boolean;

  @ApiPropertyOptional({
    description: 'Push notifications enabled',
    example: true
  })
  @IsOptional()
  @IsBoolean()
  pushNotifications?: boolean;

  @ApiPropertyOptional({
    description: 'Preferred notification types',
    example: ['all', 'video_complete', 'scrape_alert'],
    enum: NotificationPreference
  })
  @IsOptional()
  @IsEnum(NotificationPreference, { each: true })
  notificationTypes?: NotificationPreference[];

  @ApiPropertyOptional({
    description: 'Default language',
    example: 'nl'
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @ApiPropertyOptional({
    description: 'Default currency',
    example: 'EUR'
  })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;
}
