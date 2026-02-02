/**
 * Scraped Listing DTO
 * Represents the data extracted from real estate listing websites
 */

export interface ScrapedImage {
  url: string;
  alt?: string;
  isMain?: boolean;
}

// All supported sources for scraping
export type ScrapedSource =
  | 'immoweb'
  | 'zimmo'
  | 'immoscoop'
  | 'hillewaere'
  | 'heylen'
  | 'swevers'
  | 'era'
  | 'spotto'
  | '2dehands'
  | 'realo'
  | 'biddit'
  | 'ikot'
  | 'nieuwbouwgids'
  | 'huislijn'
  | 'airbnb';

export interface ScrapedListing {
  // Required fields
  externalId: string;
  source: ScrapedSource;
  sourceUrl?: string;
  url?: string;
  title?: string;

  // Property details
  description?: string;
  price?: number;
  priceType?: 'sale' | 'rent';
  propertyType?: string;
  currency?: string;

  // Specifications
  bedrooms?: number;
  bathrooms?: number;
  area?: number;
  livingArea?: number;
  landArea?: number;
  surfaceArea?: number;
  yearBuilt?: number;
  buildYear?: number;
  energyRating?: string;
  energyLabel?: string;

  // Location
  address?: string;
  city?: string;
  postalCode?: string;
  province?: string;
  country?: string;
  latitude?: number;
  longitude?: number;

  // Media & Features
  images?: ScrapedImage[] | string[];
  features?: string[];

  // Detailed sections (e.g. Algemeen/Interieur/Energie)
  details?: Record<string, Record<string, string>>;

  // Raw data for debugging
  rawData?: Record<string, unknown>;

  // Metadata
  scrapedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

export class CreateScrapedListingDto implements ScrapedListing {
  externalId: string;
  source: ScrapedSource;
  sourceUrl?: string;
  url?: string;
  title: string;
  description?: string;
  price?: number;
  priceType?: 'sale' | 'rent';
  propertyType?: string;
  currency?: string;
  bedrooms?: number;
  bathrooms?: number;
  area?: number;
  livingArea?: number;
  landArea?: number;
  surfaceArea?: number;
  yearBuilt?: number;
  buildYear?: number;
  energyRating?: string;
  energyLabel?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  province?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  images: ScrapedImage[] | string[];
  features?: string[];
  details?: Record<string, Record<string, string>>;
  rawData?: Record<string, unknown>;
  scrapedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
