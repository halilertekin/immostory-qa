import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  decimal,
  jsonb,
  uniqueIndex,
  index,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// =============================================================================
// Enums
// =============================================================================

export const userRoleEnum = pgEnum('user_role', ['user', 'admin', 'agent', 'superadmin']);
export const listingSourceEnum = pgEnum('listing_source', ['immoweb', 'zimmo', 'immoscoop', 'hillewaere', 'heylen', 'swevers']);
export const listingStatusEnum = pgEnum('listing_status', ['active', 'sold', 'rented', 'expired', 'deleted']);
export const priceTypeEnum = pgEnum('price_type', ['sale', 'rent']);
export const propertyTypeEnum = pgEnum('property_type', [
  'apartment', 'house', 'villa', 'studio', 'penthouse', 'loft',
  'duplex', 'triplex', 'ground_floor', 'commercial', 'office',
  'land', 'garage', 'other',
]);
export const videoStatusEnum = pgEnum('video_status', [
  'pending', 'generating_story', 'generating_voice', 'generating_subtitles',
  'composing_assets', 'rendering_video', 'uploading', 'completed', 'failed',
]);
export const videoStyleEnum = pgEnum('video_style', ['modern', 'classic', 'luxury', 'minimalist', 'dynamic']);
export const videoLanguageEnum = pgEnum('video_language', ['nl', 'fr', 'en']);
export const socialPlatformEnum = pgEnum('social_platform', ['instagram', 'tiktok', 'youtube', 'facebook', 'linkedin']);
export const postTypeEnum = pgEnum('post_type', ['reel', 'story', 'post', 'short']);
export const postStatusEnum = pgEnum('post_status', ['draft', 'scheduled', 'publishing', 'published', 'failed']);
export const scrapeJobStatusEnum = pgEnum('scrape_job_status', ['running', 'completed', 'failed', 'partial']);
export const jobStatusEnum = pgEnum('job_status', [
  'pending',
  'scraping',
  'awaiting_approval',
  'processing', // Added for render-service status updates
  'generating_story',
  'generating_voice',
  'generating_subtitles',
  'rendering',
  'uploading',
  'completed',
  'failed',
  'cancelled',
]);

// =============================================================================
// Video Enhancement Enums
// =============================================================================

export const videoOrientationEnum = pgEnum('video_orientation', [
  'landscape', // 16:9 (1920x1080)
  'portrait', // 9:16 (1080x1920)
  'square', // 1:1 (1080x1080)
]);

export const videoResolutionEnum = pgEnum('video_resolution', [
  '720p', // 1280x720 / 720x1280
  '1080p', // 1920x1080 / 1080x1920
  '4k', // 3840x2160 / 2160x3840
]);

export const cameraEffectEnum = pgEnum('camera_effect', [
  'none',
  'dolly_zoom',
  'pull_out',
  'push_in',
  'aerial_drone',
  'low_angle',
  'high_angle',
  'aerial',
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'truck_left',
  'truck_right',
  'pedestal_down',
  'pedestal_up',
  'orbit_left',
  'orbit_right',
  'crane_down',
  'crane_up',
]);

export const avatarProviderEnum = pgEnum('avatar_provider', [
  'heygen',
  'higgsfield',
  'falai',
  'klingai',
]);

export const brandAssetTypeEnum = pgEnum('brand_asset_type', [
  'logo',
  'watermark',
  'intro_video',
  'outro_video',
]);

export const templateTypeEnum = pgEnum('template_type', ['intro', 'outro']);

export const transitionTypeEnum = pgEnum('transition_type', ['fade', 'slide', 'zoom', 'none']);

export const avatarPositionEnum = pgEnum('avatar_position', [
  'left',
  'right',
  'center',
  'fullscreen',
]);

export const avatarBackgroundTypeEnum = pgEnum('avatar_background_type', [
  'transparent',
  'blur',
  'brand',
  'custom',
]);

export const logoPositionEnum = pgEnum('logo_position', [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'center',
]);

export const effectsModeEnum = pgEnum('effects_mode', ['ai_motion', 'render', 'both']);

// =============================================================================
// Types for JSONB columns
// =============================================================================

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

export interface ListingImage {
  url: string;
  alt?: string;
  isMain?: boolean;
  order?: number;
}

export interface VideoMetadata {
  duration: number;
  resolution: { width: number; height: number };
  fileSize: number;
  format: string;
  fps: number;
  voiceId?: string;
  musicTrack?: string;
}

export interface JobMetadata {
  imagesCount?: number;
  warnings?: string[];
  providerJobId?: string;
  progress?: number;
  message?: string;
  timings?: Record<string, number>;
  extra?: Record<string, unknown>;

  // Video Settings
  videoSettings?: {
    orientation: 'landscape' | 'portrait' | 'square';
    resolution: '720p' | '1080p' | '4k';
    fps: 24 | 30 | 60;
  };

  // Audio Settings
  audioSettings?: {
    musicId?: string;
    musicVolume: number;
    voiceVolume: number;
    fadeInSeconds: number;
    fadeOutSeconds: number;
    backgroundAudioUrl?: string;
  };

  // Camera Effects Settings
  effectsSettings?: {
    defaultEffect: CameraEffect;
    effectsMode: 'ai_motion' | 'render' | 'both';
    perImageEffects?: { imageIndex: number; effect: CameraEffect }[];
    aiMotionPrompt?: string;
  };

  // Intro Settings
  introSettings?: {
    enabled: boolean;
    templateId?: string;
    customVideoPath?: string;
    duration: number;
    transition: 'fade' | 'slide' | 'zoom' | 'none';
  };

  // Outro Settings
  outroSettings?: {
    enabled: boolean;
    templateId?: string;
    customVideoPath?: string;
    duration: number;
    transition: 'fade' | 'slide' | 'zoom' | 'none';
  };

  // Brand Settings
  brandSettings?: {
    logoEnabled: boolean;
    logoPath?: string;
    logoPosition: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
    logoOpacity: number;
    logoScale: number;
    watermarkEnabled: boolean;
    watermarkPath?: string;
    watermarkOpacity: number;
    showInIntro: boolean;
    showInOutro: boolean;
    showInContent: boolean;
  };

  // Enhanced Avatar Config
  avatarConfig?: {
    enabled: boolean;
    provider: 'heygen' | 'higgsfield' | 'falai' | 'klingai';
    avatarId?: string;
    customAvatarImage?: string;
    position: 'left' | 'right' | 'center' | 'fullscreen';
    scale: number;
    backgroundType: 'transparent' | 'blur' | 'brand' | 'custom';
    backgroundPath?: string;
    voiceId?: string;
  };

  // Cost Tracking
  cost?: {
    currency: 'USD';
    totalUsd: number;
    breakdown: Record<string, number>;
  };

  // Storage
  storage?: {
    videoKey: string;
  };

  // Render Engine
  renderEngine?: 'ffmpeg' | 'remotion';
}

// Camera Effect type
export type CameraEffect =
  | 'none'
  | 'dolly_zoom'
  | 'pull_out'
  | 'push_in'
  | 'aerial_drone'
  | 'low_angle'
  | 'high_angle'
  | 'aerial'
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'truck_left'
  | 'truck_right'
  | 'pedestal_down'
  | 'pedestal_up'
  | 'orbit_left'
  | 'orbit_right'
  | 'crane_down'
  | 'crane_up';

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

export interface ScrapeError {
  url: string;
  error: string;
  timestamp: Date;
}

export interface GeoLocation {
  type: 'Point';
  coordinates: [number, number];
}

// =============================================================================
// Users Table
// =============================================================================

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }),
  name: varchar('name', { length: 255 }),
  role: userRoleEnum('role').notNull().default('user'),
  oauthProvider: varchar('oauth_provider', { length: 50 }),
  oauthId: varchar('oauth_id', { length: 255 }),
  avatarUrl: text('avatar_url'),
  preferences: jsonb('preferences').$type<UserPreferences>(),
  refreshToken: varchar('refresh_token', { length: 500 }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  emailVerified: boolean('email_verified').default(false),
  emailVerificationToken: varchar('email_verification_token', { length: 255 }),
  passwordResetToken: varchar('password_reset_token', { length: 255 }),
  passwordResetExpiresAt: timestamp('password_reset_expires_at'),
  termsAcceptedAt: timestamp('terms_accepted_at'),
  privacyAcceptedAt: timestamp('privacy_accepted_at'),
  termsVersion: varchar('terms_version', { length: 50 }),
  privacyVersion: varchar('privacy_version', { length: 50 }),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('users_email_idx').on(table.email),
  index('users_oauth_idx').on(table.oauthProvider, table.oauthId),
]);

// =============================================================================
// Listings Table
// =============================================================================

export const listings = pgTable('listings', {
  id: uuid('id').primaryKey().defaultRandom(),
  externalId: varchar('external_id', { length: 255 }).notNull(),
  source: listingSourceEnum('source').notNull(),
  sourceUrl: text('source_url').notNull(),

  // Basic info
  title: text('title').notNull(),
  description: text('description'),
  price: decimal('price', { precision: 12, scale: 2 }),
  priceType: priceTypeEnum('price_type'),

  // Property details
  propertyType: propertyTypeEnum('property_type'),
  bedrooms: integer('bedrooms'),
  bathrooms: integer('bathrooms'),
  livingArea: decimal('living_area', { precision: 10, scale: 2 }),
  landArea: decimal('land_area', { precision: 10, scale: 2 }),
  yearBuilt: integer('year_built'),
  energyRating: varchar('energy_rating', { length: 10 }),

  // Location
  address: text('address'),
  city: varchar('city', { length: 255 }),
  postalCode: varchar('postal_code', { length: 20 }),
  province: varchar('province', { length: 100 }),
  country: varchar('country', { length: 100 }).default('Belgium'),
  // Note: For PostGIS, you would use geometry type but drizzle doesn't have native support
  // We store as JSONB and handle conversion in application layer
  location: jsonb('location').$type<GeoLocation>(),
  latitude: decimal('latitude', { precision: 10, scale: 7 }),
  longitude: decimal('longitude', { precision: 10, scale: 7 }),

  // Media
  images: jsonb('images').$type<ListingImage[]>().default([]),
  features: jsonb('features').$type<string[]>().default([]),
  rawData: jsonb('raw_data'), // Original scraped data

  // Status
  status: listingStatusEnum('status').default('active'),
  lastScrapedAt: timestamp('last_scraped_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  uniqueIndex('listings_external_id_source_idx').on(table.externalId, table.source),
  index('listings_city_idx').on(table.city),
  index('listings_price_idx').on(table.price),
  index('listings_price_type_idx').on(table.priceType),
  index('listings_property_type_idx').on(table.propertyType),
  index('listings_status_idx').on(table.status),
  index('listings_created_at_idx').on(table.createdAt),
  index('listings_lat_lng_idx').on(table.latitude, table.longitude),
]);

// =============================================================================
// Videos Table
// =============================================================================

export const videos = pgTable('videos', {
  id: uuid('id').primaryKey().defaultRandom(),
  listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),

  // Video config
  language: videoLanguageEnum('language').notNull().default('nl'),
  style: videoStyleEnum('style').default('modern'),
  duration: integer('duration'), // seconds

  // Generation status
  status: videoStatusEnum('status').notNull().default('pending'),

  // Generated assets
  storyScript: text('story_script'),
  voiceUrl: text('voice_url'),
  subtitlesUrl: text('subtitles_url'),
  videoUrl: text('video_url'),
  thumbnailUrl: text('thumbnail_url'),

  // Metadata
  metadata: jsonb('metadata').$type<VideoMetadata>(),
  errorMessage: text('error_message'),

  // Workflow tracking
  workflowExecutionId: varchar('workflow_execution_id', { length: 255 }),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
}, (table) => [
  index('videos_listing_id_idx').on(table.listingId),
  index('videos_requested_by_idx').on(table.requestedBy),
  index('videos_status_idx').on(table.status),
  index('videos_created_at_idx').on(table.createdAt),
]);

// =============================================================================
// Video Jobs Table
// =============================================================================

export const videoJobs = pgTable('video_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceUrl: text('source_url').notNull(),
  source: listingSourceEnum('source').notNull(),
  requestedBy: uuid('requested_by').references(() => users.id, { onDelete: 'set null' }),
  attested: boolean('attested').notNull().default(false),

  // Job config
  language: videoLanguageEnum('language').notNull().default('nl'),
  style: videoStyleEnum('style').default('modern'),
  duration: integer('duration').notNull().default(45),

  // Status
  status: jobStatusEnum('status').notNull().default('pending'),

  // Relations to generated assets
  listingId: uuid('listing_id').references(() => listings.id, { onDelete: 'set null' }),
  videoId: uuid('video_id').references(() => videos.id, { onDelete: 'set null' }),

  // Preview/Approval flow data
  previewData: jsonb('preview_data'), // Scraped listing data for approval
  storyScript: text('story_script'), // Generated story narration
  audioUrl: text('audio_url'), // TTS audio file URL
  subtitlesUrl: text('subtitles_url'), // SRT subtitle file URL

  // Delivery
  signedUrl: text('signed_url'),
  signedUrlExpiresAt: timestamp('signed_url_expires_at'),

  // Retention
  assetRetentionUntil: timestamp('asset_retention_until'),
  scrapeDataRetentionUntil: timestamp('scrape_data_retention_until'),

  // Metadata
  metadata: jsonb('metadata').$type<JobMetadata>(),
  attemptCount: integer('attempt_count').notNull().default(0),
  correlationId: varchar('correlation_id', { length: 255 }).notNull(),
  errorMessage: text('error_message'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
}, (table) => [
  index('video_jobs_source_idx').on(table.source),
  index('video_jobs_source_url_idx').on(table.sourceUrl),
  index('video_jobs_requested_by_idx').on(table.requestedBy),
  index('video_jobs_status_idx').on(table.status),
  index('video_jobs_created_at_idx').on(table.createdAt),
]);

// =============================================================================
// Social Posts Table
// =============================================================================

export const socialPosts = pgTable('social_posts', {
  id: uuid('id').primaryKey().defaultRandom(),
  videoId: uuid('video_id').notNull().references(() => videos.id, { onDelete: 'cascade' }),

  platform: socialPlatformEnum('platform').notNull(),
  postType: postTypeEnum('post_type').notNull(),

  // Scheduling
  scheduledAt: timestamp('scheduled_at'),
  publishedAt: timestamp('published_at'),

  // Status
  status: postStatusEnum('status').notNull().default('draft'),

  // Platform response
  externalPostId: varchar('external_post_id', { length: 255 }),
  postUrl: text('post_url'),

  // Content
  caption: text('caption'),
  hashtags: jsonb('hashtags').$type<string[]>().default([]),

  // Analytics (updated periodically)
  analytics: jsonb('analytics').$type<PostAnalytics>(),

  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [
  index('social_posts_video_id_idx').on(table.videoId),
  index('social_posts_platform_idx').on(table.platform),
  index('social_posts_status_idx').on(table.status),
  index('social_posts_scheduled_at_idx').on(table.scheduledAt),
]);

// =============================================================================
// Favorites Table
// =============================================================================

export const favorites = pgTable('favorites', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  uniqueIndex('favorites_user_listing_idx').on(table.userId, table.listingId),
]);

// =============================================================================
// Notifications Table
// =============================================================================

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 50 }).notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  body: text('body'),
  data: jsonb('data'),
  read: boolean('read').default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  index('notifications_user_id_idx').on(table.userId),
  index('notifications_read_idx').on(table.read),
  index('notifications_created_at_idx').on(table.createdAt),
]);

// =============================================================================
// Brand Assets Table
// =============================================================================

export interface BrandAssetMetadata {
  width?: number;
  height?: number;
  duration?: number; // for video assets
  format?: string;
  fileSize?: number;
}

export const brandAssets = pgTable(
  'brand_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    type: brandAssetTypeEnum('type').notNull(),
    filePath: text('file_path').notNull(),
    metadata: jsonb('metadata').$type<BrandAssetMetadata>(),
    isDefault: boolean('is_default').default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('brand_assets_user_id_idx').on(table.userId),
    index('brand_assets_type_idx').on(table.type),
    index('brand_assets_is_default_idx').on(table.isDefault),
  ],
);

// =============================================================================
// Video Templates Table
// =============================================================================

export interface VideoTemplateMetadata {
  width?: number;
  height?: number;
  fps?: number;
  format?: string;
  fileSize?: number;
  thumbnailUrl?: string;
}

export const videoTemplates = pgTable(
  'video_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    type: templateTypeEnum('type').notNull(),
    filePath: text('file_path').notNull(),
    thumbnailPath: text('thumbnail_path'),
    duration: integer('duration'), // seconds
    category: varchar('category', { length: 100 }),
    metadata: jsonb('metadata').$type<VideoTemplateMetadata>(),
    isPublic: boolean('is_public').default(true),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('video_templates_type_idx').on(table.type),
    index('video_templates_category_idx').on(table.category),
    index('video_templates_is_public_idx').on(table.isPublic),
  ],
);

// =============================================================================
// Scrape Jobs Table
// =============================================================================

export const scrapeJobs = pgTable('scrape_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  source: listingSourceEnum('source').notNull(),
  status: scrapeJobStatusEnum('status').notNull().default('running'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
  totalListings: integer('total_listings'),
  newListings: integer('new_listings'),
  updatedListings: integer('updated_listings'),
  errorCount: integer('error_count').default(0),
  errors: jsonb('errors').$type<ScrapeError[]>().default([]),
}, (table) => [
  index('scrape_jobs_source_idx').on(table.source),
  index('scrape_jobs_status_idx').on(table.status),
  index('scrape_jobs_started_at_idx').on(table.startedAt),
]);

// =============================================================================
// Relations
// =============================================================================

export const usersRelations = relations(users, ({ many }) => ({
  videos: many(videos),
  favorites: many(favorites),
  notifications: many(notifications),
  brandAssets: many(brandAssets),
  videoTemplates: many(videoTemplates),
}));

export const brandAssetsRelations = relations(brandAssets, ({ one }) => ({
  user: one(users, {
    fields: [brandAssets.userId],
    references: [users.id],
  }),
}));

export const videoTemplatesRelations = relations(videoTemplates, ({ one }) => ({
  createdBy: one(users, {
    fields: [videoTemplates.createdBy],
    references: [users.id],
  }),
}));

export const listingsRelations = relations(listings, ({ many }) => ({
  videos: many(videos),
  favorites: many(favorites),
}));

export const videosRelations = relations(videos, ({ one, many }) => ({
  listing: one(listings, {
    fields: [videos.listingId],
    references: [listings.id],
  }),
  requestedBy: one(users, {
    fields: [videos.requestedBy],
    references: [users.id],
  }),
  socialPosts: many(socialPosts),
}));

export const videoJobsRelations = relations(videoJobs, ({ one }) => ({
  listing: one(listings, {
    fields: [videoJobs.listingId],
    references: [listings.id],
  }),
  video: one(videos, {
    fields: [videoJobs.videoId],
    references: [videos.id],
  }),
  requestedBy: one(users, {
    fields: [videoJobs.requestedBy],
    references: [users.id],
  }),
}));

export const socialPostsRelations = relations(socialPosts, ({ one }) => ({
  video: one(videos, {
    fields: [socialPosts.videoId],
    references: [videos.id],
  }),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, {
    fields: [favorites.userId],
    references: [users.id],
  }),
  listing: one(listings, {
    fields: [favorites.listingId],
    references: [listings.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

// =============================================================================
// Type Exports for Tables
// =============================================================================

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;

export type Video = typeof videos.$inferSelect;
export type NewVideo = typeof videos.$inferInsert;

export type VideoJob = typeof videoJobs.$inferSelect;
export type NewVideoJob = typeof videoJobs.$inferInsert;

export type SocialPost = typeof socialPosts.$inferSelect;
export type NewSocialPost = typeof socialPosts.$inferInsert;

export type Favorite = typeof favorites.$inferSelect;
export type NewFavorite = typeof favorites.$inferInsert;

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

export type ScrapeJob = typeof scrapeJobs.$inferSelect;
export type NewScrapeJob = typeof scrapeJobs.$inferInsert;

export type BrandAsset = typeof brandAssets.$inferSelect;
export type NewBrandAsset = typeof brandAssets.$inferInsert;

export type VideoTemplate = typeof videoTemplates.$inferSelect;
export type NewVideoTemplate = typeof videoTemplates.$inferInsert;
