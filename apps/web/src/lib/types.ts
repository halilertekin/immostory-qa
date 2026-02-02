// Frontend types - separate from backend shared package

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface PaginationResult<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface ApiResponse<T> {
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    hasNext?: boolean;
    hasPrev?: boolean;
  };
}

// Listing types
export interface ListingImage {
  url: string;
  alt?: string;
  isMain?: boolean;
  order?: number;
}

export interface Listing {
  id: string;
  externalId: string;
  source: 'immoweb' | 'zimmo' | 'immoscoop';
  sourceUrl?: string;
  title: string;
  description?: string;
  price?: number | string | null;
  priceType?: 'sale' | 'rent';
  listingType?: 'sale' | 'rent';
  propertyType?: 'apartment' | 'house' | 'villa' | 'studio' | 'penthouse' |
                   'loft' | 'duplex' | 'triplex' | 'ground_floor' | 'commercial' |
                   'office' | 'land' | 'garage' | 'other';
  bedrooms?: number;
  bathrooms?: number;
  area?: number;
  livingArea?: number;
  landArea?: number;
  yearBuilt?: number;
  energyRating?: string;
  address?: string;
  city?: string;
  postalCode?: string;
  province?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  images?: ListingImage[];
  features?: string[];
  status?: 'active' | 'sold' | 'rented' | 'expired' | 'deleted';
  createdAt: string;
  updatedAt: string;
}

export interface Video {
  id: string;
  listingId: string;
  language: 'nl' | 'fr' | 'en';
  style: 'modern' | 'classic' | 'luxury' | 'minimalist' | 'dynamic';
  status: 'pending' | 'generating_story' | 'generating_voice' | 'generating_subtitles' |
          'composing_assets' | 'rendering_video' | 'uploading' | 'completed' | 'failed';
  videoUrl?: string;
  thumbnailUrl?: string;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface VideoJob {
  id: string;
  sourceUrl: string;
  source: 'immoweb' | 'zimmo' | 'immoscoop';
  attested: boolean;
  language: 'nl' | 'fr' | 'en';
  style: 'modern' | 'classic' | 'luxury' | 'minimalist' | 'dynamic';
  duration: number;
  status:
    | 'pending'
    | 'scraping'
    | 'awaiting_approval'
    | 'generating_story'
    | 'generating_voice'
    | 'generating_subtitles'
    | 'rendering'
    | 'uploading'
    | 'completed'
    | 'failed'
    | 'cancelled';
  signedUrl?: string | null;
  signedUrlExpiresAt?: string | null;
  errorMessage?: string | null;
  previewData?: PreviewListing | null;
  storyScript?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface PreviewListing {
  title: string;
  description?: string;
  price?: number;
  priceType?: 'sale' | 'rent';
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  area?: number;
  city?: string;
  postalCode?: string;
  images: { url: string; alt?: string }[];
  features?: string[];
}

export interface JobPreview extends PreviewListing {
  id: string;
}

export interface SocialPost {
  id: string;
  videoId: string;
  platform: 'instagram' | 'tiktok' | 'youtube' | 'facebook' | 'linkedin';
  postType: 'reel' | 'story' | 'post' | 'short';
  status: 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed';
  scheduledAt?: string;
  publishedAt?: string;
  postUrl?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body?: string;
  read: boolean;
  createdAt: string;
}
