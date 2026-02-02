import { IsString, IsEnum, IsOptional, IsNumber, Min, Max, IsBoolean, ValidateNested, IsObject } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AvatarConfigDto {
  @ApiPropertyOptional({ description: 'Preset avatar ID' })
  @IsOptional()
  @IsString()
  avatarId?: string;

  @ApiPropertyOptional({ description: 'Custom avatar image (base64 or URL)' })
  @IsOptional()
  @IsString()
  customAvatarImage?: string;

  @ApiProperty({ enum: ['left', 'right'], description: 'Avatar position on screen' })
  @IsEnum(['left', 'right'])
  position: 'left' | 'right';

  @ApiProperty({ description: 'Avatar scale (0.5-1.0)', minimum: 0.5, maximum: 1.0, default: 0.7 })
  @IsNumber()
  @Min(0.5)
  @Max(1.0)
  scale: number;
}

export class GenerateAvatarDto {
  @ApiProperty({ description: 'Script text for avatar to speak' })
  @IsString()
  script: string;

  @ApiProperty({ enum: ['nl', 'fr', 'en'], description: 'Language code' })
  @IsEnum(['nl', 'fr', 'en'])
  language: 'nl' | 'fr' | 'en';

  @ApiProperty({ type: AvatarConfigDto, description: 'Avatar configuration' })
  @IsObject()
  @ValidateNested()
  @Type(() => AvatarConfigDto)
  avatarConfig: AvatarConfigDto;

  @ApiPropertyOptional({ description: 'Target duration in seconds' })
  @IsOptional()
  @IsNumber()
  @Min(10)
  @Max(300)
  duration?: number;
}
