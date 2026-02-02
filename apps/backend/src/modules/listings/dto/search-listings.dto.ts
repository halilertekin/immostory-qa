import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  Min,
  Max,
  MaxLength,
  IsArray,
  IsBoolean,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ListingSource, PropertyType, PriceType, SortField } from '@dakdak/shared';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export class SearchListingsDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Full-text search query' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  q?: string;

  @ApiPropertyOptional({ description: 'Filter by sources', enum: ListingSource, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(ListingSource, { each: true })
  sources?: ListingSource[];

  @ApiPropertyOptional({ description: 'Filter by property types', enum: PropertyType, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(PropertyType, { each: true })
  propertyTypes?: PropertyType[];

  @ApiPropertyOptional({ description: 'Filter by price type', enum: PriceType })
  @IsOptional()
  @IsEnum(PriceType)
  priceType?: PriceType;

  @ApiPropertyOptional({ description: 'Minimum price' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Maximum price' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ description: 'Minimum bedrooms' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minBedrooms?: number;

  @ApiPropertyOptional({ description: 'Maximum bedrooms' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxBedrooms?: number;

  @ApiPropertyOptional({ description: 'Minimum living area (m²)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minLivingArea?: number;

  @ApiPropertyOptional({ description: 'Maximum living area (m²)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxLivingArea?: number;

  @ApiPropertyOptional({ description: 'City filter' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  city?: string;

  @ApiPropertyOptional({ description: 'Province filter' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @ApiPropertyOptional({ description: 'Sort field', enum: SortField })
  @IsOptional()
  @IsEnum(SortField)
  sortBy?: SortField;

  @ApiPropertyOptional({ description: 'Include only listings with images' })
  @IsOptional()
  @IsBoolean()
  hasImages?: boolean;

  @Type(() => Number)
  @ApiPropertyOptional({ description: 'Search radius in km (for nearby search)' })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(100)
  radius?: number;

  @ApiPropertyOptional({ description: 'Latitude for nearby search' })
  @IsOptional()
  @IsNumber()
  lat?: number;

  @ApiPropertyOptional({ description: 'Longitude for nearby search' })
  @IsOptional()
  @IsNumber()
  lng?: number;
}
