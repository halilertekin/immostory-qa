import { IsString, IsEnum, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateBrandAssetDto {
  @ApiProperty({ description: 'Asset name' })
  @IsString()
  name: string;

  @ApiProperty({
    description: 'Asset type',
    enum: ['logo', 'watermark', 'intro_video', 'outro_video'],
  })
  @IsEnum(['logo', 'watermark', 'intro_video', 'outro_video'])
  type: string;

  @ApiPropertyOptional({ description: 'Set as default for this type' })
  @IsBoolean()
  @IsOptional()
  isDefault?: boolean;
}
