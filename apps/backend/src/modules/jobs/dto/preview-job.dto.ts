import { IsUrl, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PreviewJobDto {
  @ApiProperty({
    description: 'URL of the property listing to preview',
    example: 'https://www.immoweb.be/en/classified/house/for-sale/brussels/1000/12345678',
  })
  @IsUrl()
  @IsNotEmpty()
  url: string;
}
