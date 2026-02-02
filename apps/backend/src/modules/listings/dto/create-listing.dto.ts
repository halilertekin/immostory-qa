import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsObject,
  IsArray,
  IsDateString,
  MaxLength,
  Min,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Expose } from 'class-transformer';
import { ListingSource, PropertyType, PriceType, EnergyRating } from '@dakdak/shared';

class LocationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lng?: number;
}

export class CreateListingDto {
  @ApiProperty({ description: 'External ID from source platform' })
  @IsString()
  @MaxLength(255)
  externalId: string;

  @ApiProperty({ description: 'Source platform', enum: ListingSource })
  @IsEnum(ListingSource)
  source: ListingSource;

  @ApiProperty({ description: 'Source URL' })
  @IsString()
  sourceUrl: string;

  @ApiProperty({ description: 'Listing title' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ description: 'Listing description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ description: 'Price' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({ description: 'Price type', enum: PriceType })
  @IsOptional()
  @IsEnum(PriceType)
  priceType?: PriceType;

  @ApiPropertyOptional({ description: 'Property type', enum: PropertyType })
  @IsOptional()
  @IsEnum(PropertyType)
  propertyType?: PropertyType;

  @ApiPropertyOptional({ description: 'Number of bedrooms' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  bedrooms?: number;

  @ApiPropertyOptional({ description: 'Number of bathrooms' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  bathrooms?: number;

  @ApiPropertyOptional({ description: 'Living area in square meters' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  livingArea?: number;

  @ApiPropertyOptional({ description: 'Land area in square meters' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  landArea?: number;

  @ApiPropertyOptional({ description: 'Year built' })
  @IsOptional()
  @IsNumber()
  @Min(1000)
  yearBuilt?: number;

  @ApiPropertyOptional({ description: 'Energy rating', enum: EnergyRating })
  @IsOptional()
  @IsEnum(EnergyRating)
  energyRating?: EnergyRating;

  @ApiPropertyOptional({ description: 'Street address' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @ApiPropertyOptional({ description: 'City' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  city?: string;

  @ApiPropertyOptional({ description: 'Postal code' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @ApiPropertyOptional({ description: 'Province' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @ApiPropertyOptional({ description: 'Geographic location (lat/lng)', type: LocationDto })
  @IsOptional()
  @IsObject()
  location?: LocationDto;

  @ApiPropertyOptional({ description: 'Image URLs' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @ApiPropertyOptional({ description: 'Property features' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  features?: string[];

  @ApiPropertyOptional({ description: 'Raw data from source' })
  @IsOptional()
  @IsObject()
  rawData?: Record<string, unknown>;
}
