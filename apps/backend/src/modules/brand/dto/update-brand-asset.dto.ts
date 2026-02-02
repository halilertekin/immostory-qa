import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateBrandAssetDto {
  @ApiProperty({ description: 'Asset name' })
  @IsString()
  name: string;
}
