/**
 * Database Schema for ImmoStory Render Service
 * These schemas mirror the main database structure for read/write operations
 */

import { pgTable, text, timestamp, uuid, jsonb, integer, boolean } from 'drizzle-orm/pg-core';

export const videoJobs = pgTable('video_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceUrl: text('source_url'),
  source: text('source'),
  requestedBy: uuid('requested_by'),
  attested: boolean('attested').default(false),
  language: text('language'),
  style: text('style'),
  duration: integer('duration'),
  status: text('status'),
  listingId: uuid('listing_id'),
  videoId: uuid('video_id'),
  signedUrl: text('signed_url'),
  signedUrlExpiresAt: timestamp('signed_url_expires_at'),
  assetRetentionUntil: timestamp('asset_retention_until'),
  scrapeDataRetentionUntil: timestamp('scrape_data_retention_until'),
  metadata: jsonb('metadata').$type<{
    renderEngine?: 'remotion' | 'ffmpeg';
    voiceId?: string;
    musicId?: string;
    musicVolume?: number;
    avatarConfig?: {
      enabled: boolean;
      provider?: string;
      avatarId?: string;
      voiceId?: string;
      customAvatarImage?: string;
      position: 'left' | 'right' | 'center' | 'fullscreen';
      scale: number;
      backgroundType?: string;
    };
    avatarVideoUrl?: string;
    duration?: number;
    style?: string;
    language?: string;
    storyStyle?: string;
    motionProfile?: string;
    timings?: Record<string, number>;
    stage?: string;
    message?: string;
    progress?: number;
    error?: string;
  }>(),
  attemptCount: integer('attempt_count').default(0),
  correlationId: text('correlation_id'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  completedAt: timestamp('completed_at'),
  previewData: jsonb('preview_data'),
  storyScript: text('story_script'),
  audioUrl: text('audio_url'),
  subtitlesUrl: text('subtitles_url'),
});

export const listings = pgTable('listings', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description'),
  price: integer('price'),
  address: text('address'),
  city: text('city'),
  postalCode: text('postal_code'),
  country: text('country').default('Belgium'),
  propertyType: text('property_type'),
  bedrooms: integer('bedrooms'),
  bathrooms: integer('bathrooms'),
  livingArea: text('living_area'), // decimal in backend, text here for compatibility
  images: jsonb('images').$type<string[]>(),
  features: jsonb('features').$type<string[]>(),
  sourceUrl: text('source_url'),
  source: text('source'),
  latitude: text('latitude'),
  longitude: text('longitude'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export type VideoJob = typeof videoJobs.$inferSelect;
export type NewVideoJob = typeof videoJobs.$inferInsert;
export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;
