// =============================================================================
// User Types
// =============================================================================

export const UserRole = {
  User: 'user',
  Admin: 'admin',
  Agent: 'agent',
  SuperAdmin: 'superadmin',
} as const;
export type UserRole = typeof UserRole[keyof typeof UserRole];

export interface UserPreferences {
  language: 'nl' | 'fr' | 'en';
  notifications: {
    email: boolean;
    push: boolean;
    newListings: boolean;
    priceChanges: boolean;
    videoReady: boolean;
  };
  searchDefaults?: {
    priceMin?: number;
    priceMax?: number;
    propertyTypes?: string[];
    cities?: string[];
  };
}

export interface User {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  avatarUrl: string | null;
  preferences: UserPreferences | null;
  createdAt: Date;
  updatedAt: Date;
}

// =============================================================================
// Listing Types
// =============================================================================

export const ListingSource = {
  Immoweb: 'immoweb',
  Zimmo: 'zimmo',
  Immoscoop: 'immoscoop',
  Hillewaere: 'hillewaere',
  Heylen: 'heylen',
  Swevers: 'swevers',
} as const;
export type ListingSource = typeof ListingSource[keyof typeof ListingSource];

export const ListingStatus = {
  Active: 'active',
  Sold: 'sold',
  Rented: 'rented',
  Expired: 'expired',
  Deleted: 'deleted',
} as const;
export type ListingStatus = typeof ListingStatus[keyof typeof ListingStatus];

export const PriceType = {
  Sale: 'sale',
  Rent: 'rent',
} as const;
export type PriceType = typeof PriceType[keyof typeof PriceType];

export const PropertyType = {
  Apartment: 'apartment',
  House: 'house',
  Villa: 'villa',
  Studio: 'studio',
  Penthouse: 'penthouse',
  Loft: 'loft',
  Duplex: 'duplex',
  Triplex: 'triplex',
  GroundFloor: 'ground_floor',
  Commercial: 'commercial',
  Office: 'office',
  Land: 'land',
  Garage: 'garage',
  Other: 'other',
} as const;
export type PropertyType = typeof PropertyType[keyof typeof PropertyType];

export const EnergyRating = {
  APlus: 'A_plus',
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  E: 'E',
  F: 'F',
  G: 'G',
} as const;
export type EnergyRating = typeof EnergyRating[keyof typeof EnergyRating];

export const SortField = {
  Price: 'price',
  CreatedAt: 'createdAt',
  UpdatedAt: 'updatedAt',
  LivingArea: 'livingArea',
  Bedrooms: 'bedrooms',
  Relevance: 'relevance',
} as const;
export type SortField = typeof SortField[keyof typeof SortField];

export const NotificationPreference = {
  All: 'all',
  VideoComplete: 'video_complete',
  ScrapeAlert: 'scrape_alert',
  PriceChange: 'price_change',
} as const;
export type NotificationPreference = typeof NotificationPreference[keyof typeof NotificationPreference];

export interface GeoLocation {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface ListingImage {
  url: string;
  alt?: string;
  isMain?: boolean;
  order?: number;
}

export interface Listing {
  id: string;
  externalId: string;
  source: ListingSource;
  sourceUrl: string;

  title: string;
  description: string | null;
  price: number | null;
  priceType: PriceType;

  propertyType: PropertyType | null;
  bedrooms: number | null;
  bathrooms: number | null;
  livingArea: number | null;
  landArea: number | null;
  yearBuilt: number | null;
  energyRating: EnergyRating | null;

  address: string | null;
  city: string | null;
  postalCode: string | null;
  province: string | null;
  country: string;
  location: GeoLocation | null;

  images: ListingImage[];
  features: string[];

  status: ListingStatus;
  lastScrapedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListingSearchParams {
  query?: string;
  source?: ListingSource | ListingSource[];
  priceType?: PriceType;
  priceMin?: number;
  priceMax?: number;
  propertyType?: PropertyType | PropertyType[];
  bedroomsMin?: number;
  bedroomsMax?: number;
  livingAreaMin?: number;
  livingAreaMax?: number;
  city?: string | string[];
  postalCode?: string | string[];
  province?: string | string[];
  nearLocation?: { lat: number; lng: number; radiusKm: number };
  status?: ListingStatus;
  sortBy?: 'price' | 'createdAt' | 'updatedAt' | 'livingArea';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

// =============================================================================
// Video Job Types
// =============================================================================

export const JobStatus = {
  Pending: 'pending',
  Scraping: 'scraping',
  AwaitingApproval: 'awaiting_approval',
  GeneratingStory: 'generating_story',
  GeneratingVoice: 'generating_voice',
  GeneratingSubtitles: 'generating_subtitles',
  Rendering: 'rendering',
  Uploading: 'uploading',
  Completed: 'completed',
  Failed: 'failed',
  Cancelled: 'cancelled',
} as const;
export type JobStatus = typeof JobStatus[keyof typeof JobStatus];

export interface VideoJob {
  id: string;
  sourceUrl: string;
  source: ListingSource;
  requestedBy: string | null;
  attested: boolean;
  language: VideoLanguage;
  style: VideoStyle;
  duration: number;
  status: JobStatus;
  listingId: string | null;
  videoId: string | null;
  signedUrl: string | null;
  signedUrlExpiresAt: Date | null;
  assetRetentionUntil: Date | null;
  scrapeDataRetentionUntil: Date | null;
  attemptCount: number;
  correlationId: string;
  errorMessage: string | null;
  // New fields for preview/approval flow
  previewData: Record<string, unknown> | null;
  storyScript: string | null;
  audioUrl: string | null;
  subtitlesUrl: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

// =============================================================================
// Video Types
// =============================================================================

export const VideoStatus = {
  Pending: 'pending',
  GeneratingStory: 'generating_story',
  GeneratingVoice: 'generating_voice',
  GeneratingSubtitles: 'generating_subtitles',
  ComposingAssets: 'composing_assets',
  RenderingVideo: 'rendering_video',
  Uploading: 'uploading',
  Completed: 'completed',
  Failed: 'failed',
} as const;
export type VideoStatus = typeof VideoStatus[keyof typeof VideoStatus];

export const VideoStyle = {
  Modern: 'modern',
  Classic: 'classic',
  Luxury: 'luxury',
  Minimalist: 'minimalist',
  Dynamic: 'dynamic',
} as const;
export type VideoStyle = typeof VideoStyle[keyof typeof VideoStyle];

export const VideoLanguage = {
  Nl: 'nl',
  Fr: 'fr',
  En: 'en',
} as const;
export type VideoLanguage = typeof VideoLanguage[keyof typeof VideoLanguage];

// =============================================================================
// Video Enhancement Types
// =============================================================================

export const VideoOrientation = {
  Landscape: 'landscape',
  Portrait: 'portrait',
  Square: 'square',
} as const;
export type VideoOrientation = typeof VideoOrientation[keyof typeof VideoOrientation];

export const VideoResolution = {
  HD: '720p',
  FullHD: '1080p',
  UHD4K: '4k',
} as const;
export type VideoResolution = typeof VideoResolution[keyof typeof VideoResolution];

export const CameraEffect = {
  None: 'none',
  DollyZoom: 'dolly_zoom',
  PullOut: 'pull_out',
  PushIn: 'push_in',
  AerialDrone: 'aerial_drone',
  LowAngle: 'low_angle',
  HighAngle: 'high_angle',
  Aerial: 'aerial',
  ZoomIn: 'zoom_in',
  ZoomOut: 'zoom_out',
  PanLeft: 'pan_left',
  PanRight: 'pan_right',
  TruckLeft: 'truck_left',
  TruckRight: 'truck_right',
  PedestalDown: 'pedestal_down',
  PedestalUp: 'pedestal_up',
  OrbitLeft: 'orbit_left',
  OrbitRight: 'orbit_right',
  CraneDown: 'crane_down',
  CraneUp: 'crane_up',
} as const;
export type CameraEffect = typeof CameraEffect[keyof typeof CameraEffect];

export const AvatarProvider = {
  HeyGen: 'heygen',
  Higgsfield: 'higgsfield',
  FalAI: 'falai',
  KlingAI: 'klingai',
  Replicate: 'replicate',
} as const;
export type AvatarProvider = typeof AvatarProvider[keyof typeof AvatarProvider];

export const EffectsMode = {
  AIMotion: 'ai_motion',
  Render: 'render',
  Both: 'both',
} as const;
export type EffectsMode = typeof EffectsMode[keyof typeof EffectsMode];

export const TransitionType = {
  Fade: 'fade',
  Slide: 'slide',
  Zoom: 'zoom',
  None: 'none',
} as const;
export type TransitionType = typeof TransitionType[keyof typeof TransitionType];

export const AvatarPosition = {
  Left: 'left',
  Right: 'right',
  Center: 'center',
  Fullscreen: 'fullscreen',
} as const;
export type AvatarPosition = typeof AvatarPosition[keyof typeof AvatarPosition];

export const AvatarBackgroundType = {
  Transparent: 'transparent',
  Blur: 'blur',
  Brand: 'brand',
  Custom: 'custom',
} as const;
export type AvatarBackgroundType = typeof AvatarBackgroundType[keyof typeof AvatarBackgroundType];

export const LogoPosition = {
  TopLeft: 'top-left',
  TopRight: 'top-right',
  BottomLeft: 'bottom-left',
  BottomRight: 'bottom-right',
  Center: 'center',
} as const;
export type LogoPosition = typeof LogoPosition[keyof typeof LogoPosition];

export const BrandAssetType = {
  Logo: 'logo',
  Watermark: 'watermark',
  IntroVideo: 'intro_video',
  OutroVideo: 'outro_video',
} as const;
export type BrandAssetType = typeof BrandAssetType[keyof typeof BrandAssetType];

export const TemplateType = {
  Intro: 'intro',
  Outro: 'outro',
} as const;
export type TemplateType = typeof TemplateType[keyof typeof TemplateType];

// Video Settings Interfaces
export interface VideoSettings {
  orientation: VideoOrientation;
  resolution: VideoResolution;
  fps: 24 | 30 | 60;
}

export interface AudioSettings {
  musicId?: string;
  musicVolume: number;
  voiceVolume: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  backgroundAudioUrl?: string;
}

export interface PerImageEffect {
  imageIndex: number;
  effect: CameraEffect;
}

export interface EffectsSettings {
  defaultEffect: CameraEffect;
  effectsMode: EffectsMode;
  perImageEffects?: PerImageEffect[];
  aiMotionPrompt?: string;
}

export interface IntroOutroSettings {
  enabled: boolean;
  templateId?: string;
  customVideoPath?: string;
  duration: number;
  transition: TransitionType;
}

export interface BrandSettings {
  logoEnabled: boolean;
  logoPath?: string;
  logoPosition: LogoPosition;
  logoOpacity: number;
  logoScale: number;
  watermarkEnabled: boolean;
  watermarkPath?: string;
  watermarkOpacity: number;
  showInIntro: boolean;
  showInOutro: boolean;
  showInContent: boolean;
}

export interface EnhancedAvatarConfig {
  enabled: boolean;
  provider: AvatarProvider;
  avatarId?: string;
  customAvatarImage?: string;
  position: AvatarPosition;
  scale: number;
  backgroundType: AvatarBackgroundType;
  backgroundPath?: string;
  voiceId?: string;
}

export interface CostBreakdown {
  currency: 'USD';
  totalUsd: number;
  breakdown: Record<string, number>;
}

export interface ExtendedJobMetadata {
  // Basic metadata
  imagesCount?: number;
  warnings?: string[];
  providerJobId?: string;
  progress?: number;
  message?: string;
  timings?: Record<string, number>;
  extra?: Record<string, unknown>;

  // Video Settings
  videoSettings?: VideoSettings;

  // Audio Settings
  audioSettings?: AudioSettings;

  // Camera Effects Settings
  effectsSettings?: EffectsSettings;

  // Intro Settings
  introSettings?: IntroOutroSettings;

  // Outro Settings
  outroSettings?: IntroOutroSettings;

  // Brand Settings
  brandSettings?: BrandSettings;

  // Enhanced Avatar Config
  avatarConfig?: EnhancedAvatarConfig;

  // Cost Tracking
  cost?: CostBreakdown;

  // Storage
  storage?: {
    videoKey: string;
  };

  // Render Engine
  renderEngine?: 'ffmpeg' | 'remotion';
}

// Brand Asset Interface
export interface BrandAsset {
  id: string;
  userId: string;
  name: string;
  type: BrandAssetType;
  filePath: string;
  metadata?: {
    width?: number;
    height?: number;
    duration?: number;
    format?: string;
    fileSize?: number;
  };
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Video Template Interface
export interface VideoTemplate {
  id: string;
  name: string;
  description?: string;
  type: TemplateType;
  filePath: string;
  thumbnailPath?: string;
  duration?: number;
  category?: string;
  metadata?: {
    width?: number;
    height?: number;
    fps?: number;
    format?: string;
    fileSize?: number;
    thumbnailUrl?: string;
  };
  isPublic: boolean;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Camera Effect Definition (for UI)
export interface CameraEffectDefinition {
  id: CameraEffect;
  name: string;
  description: string;
  icon: string;
  category: 'zoom' | 'pan' | 'movement' | 'angle' | 'special';
}

export interface VideoMetadata {
  duration: number; // seconds
  resolution: { width: number; height: number };
  fileSize: number; // bytes
  format: string;
  fps: number;
  voiceId?: string;
  musicTrack?: string;
}

export interface Video {
  id: string;
  listingId: string;
  requestedBy: string | null;

  language: VideoLanguage;
  style: VideoStyle;
  duration: number | null;

  status: VideoStatus;

  storyScript: string | null;
  voiceUrl: string | null;
  subtitlesUrl: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;

  metadata: VideoMetadata | null;
  errorMessage: string | null;
  workflowExecutionId: string | null;

  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export interface VideoRequestParams {
  listingId: string;
  language?: VideoLanguage;
  style?: VideoStyle;
}

// =============================================================================
// Social Post Types
// =============================================================================

export const SocialPlatform = {
  Instagram: 'instagram',
  Tiktok: 'tiktok',
  Youtube: 'youtube',
  Facebook: 'facebook',
  Linkedin: 'linkedin',
} as const;
export type SocialPlatform = typeof SocialPlatform[keyof typeof SocialPlatform];

export const PostType = {
  Reel: 'reel',
  Story: 'story',
  Post: 'post',
  Short: 'short',
} as const;
export type PostType = typeof PostType[keyof typeof PostType];

export const PostStatus = {
  Draft: 'draft',
  Scheduled: 'scheduled',
  Publishing: 'publishing',
  Published: 'published',
  Failed: 'failed',
} as const;
export type PostStatus = typeof PostStatus[keyof typeof PostStatus];

export interface PostAnalytics {
  views?: number;
  likes?: number;
  comments?: number;
  shares?: number;
  saves?: number;
  reach?: number;
  engagement?: number;
  lastUpdated?: Date;
}

export interface SocialPost {
  id: string;
  videoId: string;

  platform: SocialPlatform;
  postType: PostType;

  scheduledAt: Date | null;
  publishedAt: Date | null;

  status: PostStatus;

  externalPostId: string | null;
  postUrl: string | null;

  caption: string | null;
  hashtags: string[];

  analytics: PostAnalytics | null;
  errorMessage: string | null;

  createdAt: Date;
  updatedAt: Date;
}

// =============================================================================
// Scrape Job Types
// =============================================================================

export const ScrapeJobStatus = {
  Running: 'running',
  Completed: 'completed',
  Failed: 'failed',
  Partial: 'partial',
} as const;
export type ScrapeJobStatus = typeof ScrapeJobStatus[keyof typeof ScrapeJobStatus];

export interface ScrapeError {
  url: string;
  error: string;
  timestamp: Date;
}

export interface ScrapeJob {
  id: string;
  source: ListingSource;
  status: ScrapeJobStatus;
  startedAt: Date;
  completedAt: Date | null;
  totalListings: number | null;
  newListings: number | null;
  updatedListings: number | null;
  errorCount: number;
  errors: ScrapeError[];
}

// =============================================================================
// API Response Types
// =============================================================================

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface ApiError {
  statusCode: number;
  message: string;
  error?: string;
  details?: Record<string, unknown>;
}

// =============================================================================
// Webhook Types
// =============================================================================

export interface WebhookPayload<T = unknown> {
  event: string;
  timestamp: number;
  data: T;
  signature?: string;
}

export interface ScrapeCompletePayload {
  jobId: string;
  source: ListingSource;
  status: ScrapeJobStatus;
  stats: {
    total: number;
    new: number;
    updated: number;
    errors: number;
  };
}

export interface VideoCompletePayload {
  videoId: string;
  status: VideoStatus;
  videoUrl?: string;
  thumbnailUrl?: string;
  error?: string;
}

export interface VideoJobUpdatePayload {
  jobId: string;
  status: JobStatus;
  listingId?: string;
  videoId?: string;
  signedUrl?: string;
  signedUrlExpiresAt?: string;
  assetRetentionUntil?: string;
  scrapeDataRetentionUntil?: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface PublishCompletePayload {
  postId: string;
  platform: SocialPlatform;
  status: PostStatus;
  postUrl?: string;
  externalPostId?: string;
  error?: string;
}
