// =============================================================================
// Belgian Provinces
// =============================================================================

export const BELGIAN_PROVINCES = [
  'Antwerp',
  'Brussels',
  'East Flanders',
  'Flemish Brabant',
  'Hainaut',
  'Liège',
  'Limburg',
  'Luxembourg',
  'Namur',
  'Walloon Brabant',
  'West Flanders',
] as const;

export type BelgianProvince = (typeof BELGIAN_PROVINCES)[number];

// =============================================================================
// Listing Sources Configuration
// =============================================================================

export const LISTING_SOURCES = {
  immoweb: {
    name: 'Immoweb',
    baseUrl: 'https://www.immoweb.be',
    searchUrl: 'https://www.immoweb.be/en/search',
    rateLimit: 30, // requests per minute
  },
  zimmo: {
    name: 'Zimmo',
    baseUrl: 'https://www.zimmo.be',
    searchUrl: 'https://www.zimmo.be/en/search',
    rateLimit: 30,
  },
  immoscoop: {
    name: 'Immoscoop',
    baseUrl: 'https://www.immoscoop.be',
    searchUrl: 'https://www.immoscoop.be/en/search',
    rateLimit: 30,
  },
} as const;

// =============================================================================
// Property Types Mapping
// =============================================================================

export const PROPERTY_TYPE_LABELS: Record<string, { nl: string; fr: string; en: string }> = {
  apartment: { nl: 'Appartement', fr: 'Appartement', en: 'Apartment' },
  house: { nl: 'Huis', fr: 'Maison', en: 'House' },
  villa: { nl: 'Villa', fr: 'Villa', en: 'Villa' },
  studio: { nl: 'Studio', fr: 'Studio', en: 'Studio' },
  penthouse: { nl: 'Penthouse', fr: 'Penthouse', en: 'Penthouse' },
  loft: { nl: 'Loft', fr: 'Loft', en: 'Loft' },
  duplex: { nl: 'Duplex', fr: 'Duplex', en: 'Duplex' },
  triplex: { nl: 'Triplex', fr: 'Triplex', en: 'Triplex' },
  ground_floor: { nl: 'Gelijkvloers', fr: 'Rez-de-chaussée', en: 'Ground Floor' },
  commercial: { nl: 'Commercieel', fr: 'Commercial', en: 'Commercial' },
  office: { nl: 'Kantoor', fr: 'Bureau', en: 'Office' },
  land: { nl: 'Grond', fr: 'Terrain', en: 'Land' },
  garage: { nl: 'Garage', fr: 'Garage', en: 'Garage' },
  other: { nl: 'Andere', fr: 'Autre', en: 'Other' },
};

// =============================================================================
// Energy Ratings
// =============================================================================

export const ENERGY_RATINGS = ['A++', 'A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
export type EnergyRatingValue = (typeof ENERGY_RATINGS)[number];

// =============================================================================
// Video Configuration
// =============================================================================

export const VIDEO_CONFIG = {
  styles: {
    modern: {
      name: { nl: 'Modern', fr: 'Moderne', en: 'Modern' },
      description: 'Clean, contemporary design with smooth transitions',
    },
    classic: {
      name: { nl: 'Klassiek', fr: 'Classique', en: 'Classic' },
      description: 'Elegant, timeless style with fade transitions',
    },
    luxury: {
      name: { nl: 'Luxe', fr: 'Luxe', en: 'Luxury' },
      description: 'Premium feel with cinematic effects',
    },
    minimalist: {
      name: { nl: 'Minimalistisch', fr: 'Minimaliste', en: 'Minimalist' },
      description: 'Simple and focused on the property',
    },
    dynamic: {
      name: { nl: 'Dynamisch', fr: 'Dynamique', en: 'Dynamic' },
      description: 'Fast-paced with energetic music',
    },
  },
  defaultDuration: 45, // seconds
  maxDuration: 60, // seconds
  defaultLanguage: 'nl' as const,
  supportedLanguages: ['nl', 'fr', 'en'] as const,
  resolution: {
    portrait: { width: 1080, height: 1920 }, // 9:16 for TikTok/Reels
    landscape: { width: 1920, height: 1080 }, // 16:9 for YouTube
    square: { width: 1080, height: 1080 }, // 1:1 for Instagram
  },
} as const;

// =============================================================================
// Job Configuration
// =============================================================================

export const JOB_CONFIG = {
  duration: {
    min: 30,
    max: 60,
    default: 45,
  },
  images: {
    max: 20,
  },
  cacheHours: 24,
  signedUrlTtlHours: 24,
  assetRetentionDays: 90,
} as const;

// =============================================================================
// Social Media Configuration
// =============================================================================

export const SOCIAL_PLATFORMS = {
  instagram: {
    name: 'Instagram',
    maxCaptionLength: 2200,
    maxHashtags: 30,
    supportedFormats: ['reel', 'story', 'post'] as const,
    aspectRatios: ['9:16', '1:1', '4:5'] as const,
  },
  tiktok: {
    name: 'TikTok',
    maxCaptionLength: 2200,
    maxHashtags: 100,
    supportedFormats: ['reel'] as const,
    aspectRatios: ['9:16'] as const,
  },
  youtube: {
    name: 'YouTube',
    maxCaptionLength: 5000,
    maxHashtags: 15,
    supportedFormats: ['short', 'post'] as const,
    aspectRatios: ['9:16', '16:9'] as const,
  },
  facebook: {
    name: 'Facebook',
    maxCaptionLength: 63206,
    maxHashtags: 30,
    supportedFormats: ['reel', 'post'] as const,
    aspectRatios: ['9:16', '16:9', '1:1'] as const,
  },
  linkedin: {
    name: 'LinkedIn',
    maxCaptionLength: 3000,
    maxHashtags: 30,
    supportedFormats: ['post'] as const,
    aspectRatios: ['16:9', '1:1'] as const,
  },
} as const;

// =============================================================================
// API Configuration
// =============================================================================

export const API_CONFIG = {
  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
  },
  search: {
    minQueryLength: 2,
    maxResults: 1000,
  },
  rateLimit: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 100,
  },
  cache: {
    listingsTTL: 300, // 5 minutes
    searchTTL: 60, // 1 minute
    userTTL: 3600, // 1 hour
  },
} as const;

// =============================================================================
// Webhook Events
// =============================================================================

export const WEBHOOK_EVENTS = {
  SCRAPE_STARTED: 'scrape.started',
  SCRAPE_COMPLETED: 'scrape.completed',
  SCRAPE_FAILED: 'scrape.failed',
  VIDEO_REQUESTED: 'video.requested',
  VIDEO_PROCESSING: 'video.processing',
  VIDEO_COMPLETED: 'video.completed',
  VIDEO_FAILED: 'video.failed',
  PUBLISH_SCHEDULED: 'publish.scheduled',
  PUBLISH_STARTED: 'publish.started',
  PUBLISH_COMPLETED: 'publish.completed',
  PUBLISH_FAILED: 'publish.failed',
} as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[keyof typeof WEBHOOK_EVENTS];
