CREATE TYPE "public"."job_status" AS ENUM('pending', 'extracting', 'analyzing', 'rendering', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."listing_source" AS ENUM('immoweb', 'zimmo', 'immoscoop');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('active', 'sold', 'rented', 'expired', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."post_status" AS ENUM('draft', 'scheduled', 'publishing', 'published', 'failed');--> statement-breakpoint
CREATE TYPE "public"."post_type" AS ENUM('reel', 'story', 'post', 'short');--> statement-breakpoint
CREATE TYPE "public"."price_type" AS ENUM('sale', 'rent');--> statement-breakpoint
CREATE TYPE "public"."property_type" AS ENUM('apartment', 'house', 'villa', 'studio', 'penthouse', 'loft', 'duplex', 'triplex', 'ground_floor', 'commercial', 'office', 'land', 'garage', 'other');--> statement-breakpoint
CREATE TYPE "public"."scrape_job_status" AS ENUM('running', 'completed', 'failed', 'partial');--> statement-breakpoint
CREATE TYPE "public"."social_platform" AS ENUM('instagram', 'tiktok', 'youtube', 'facebook', 'linkedin');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin', 'agent');--> statement-breakpoint
CREATE TYPE "public"."video_language" AS ENUM('nl', 'fr', 'en');--> statement-breakpoint
CREATE TYPE "public"."video_status" AS ENUM('pending', 'generating_story', 'generating_voice', 'generating_subtitles', 'composing_assets', 'rendering_video', 'uploading', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."video_style" AS ENUM('modern', 'classic', 'luxury', 'minimalist', 'dynamic');--> statement-breakpoint
CREATE TABLE "favorites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_id" varchar(255) NOT NULL,
	"source" "listing_source" NOT NULL,
	"source_url" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"price" numeric(12, 2),
	"price_type" "price_type",
	"property_type" "property_type",
	"bedrooms" integer,
	"bathrooms" integer,
	"living_area" numeric(10, 2),
	"land_area" numeric(10, 2),
	"year_built" integer,
	"energy_rating" varchar(10),
	"address" text,
	"city" varchar(255),
	"postal_code" varchar(20),
	"province" varchar(100),
	"country" varchar(100) DEFAULT 'Belgium',
	"location" jsonb,
	"latitude" numeric(10, 7),
	"longitude" numeric(10, 7),
	"images" jsonb DEFAULT '[]'::jsonb,
	"features" jsonb DEFAULT '[]'::jsonb,
	"raw_data" jsonb,
	"status" "listing_status" DEFAULT 'active',
	"last_scraped_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" varchar(50) NOT NULL,
	"title" varchar(255) NOT NULL,
	"body" text,
	"data" jsonb,
	"read" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scrape_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "listing_source" NOT NULL,
	"status" "scrape_job_status" DEFAULT 'running' NOT NULL,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	"total_listings" integer,
	"new_listings" integer,
	"updated_listings" integer,
	"error_count" integer DEFAULT 0,
	"errors" jsonb DEFAULT '[]'::jsonb
);
--> statement-breakpoint
CREATE TABLE "social_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"video_id" uuid NOT NULL,
	"platform" "social_platform" NOT NULL,
	"post_type" "post_type" NOT NULL,
	"scheduled_at" timestamp,
	"published_at" timestamp,
	"status" "post_status" DEFAULT 'draft' NOT NULL,
	"external_post_id" varchar(255),
	"post_url" text,
	"caption" text,
	"hashtags" jsonb DEFAULT '[]'::jsonb,
	"analytics" jsonb,
	"error_message" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" varchar(255),
	"name" varchar(255),
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"oauth_provider" varchar(50),
	"oauth_id" varchar(255),
	"avatar_url" text,
	"preferences" jsonb,
	"refresh_token" varchar(500),
	"refresh_token_expires_at" timestamp,
	"email_verified" boolean DEFAULT false,
	"email_verification_token" varchar(255),
	"password_reset_token" varchar(255),
	"password_reset_expires_at" timestamp,
	"last_login_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "video_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_url" text NOT NULL,
	"source" "listing_source" NOT NULL,
	"requested_by" uuid,
	"attested" boolean DEFAULT false NOT NULL,
	"language" "video_language" DEFAULT 'nl' NOT NULL,
	"style" "video_style" DEFAULT 'modern',
	"duration" integer DEFAULT 45 NOT NULL,
	"status" "job_status" DEFAULT 'pending' NOT NULL,
	"listing_id" uuid,
	"video_id" uuid,
	"signed_url" text,
	"signed_url_expires_at" timestamp,
	"asset_retention_until" timestamp,
	"scrape_data_retention_until" timestamp,
	"metadata" jsonb,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"correlation_id" varchar(255) NOT NULL,
	"error_message" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "videos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"requested_by" uuid,
	"language" "video_language" DEFAULT 'nl' NOT NULL,
	"style" "video_style" DEFAULT 'modern',
	"duration" integer,
	"status" "video_status" DEFAULT 'pending' NOT NULL,
	"story_script" text,
	"voice_url" text,
	"subtitles_url" text,
	"video_url" text,
	"thumbnail_url" text,
	"metadata" jsonb,
	"error_message" text,
	"workflow_execution_id" varchar(255),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_posts" ADD CONSTRAINT "social_posts_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_jobs" ADD CONSTRAINT "video_jobs_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_jobs" ADD CONSTRAINT "video_jobs_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_jobs" ADD CONSTRAINT "video_jobs_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "favorites_user_listing_idx" ON "favorites" USING btree ("user_id","listing_id");--> statement-breakpoint
CREATE UNIQUE INDEX "listings_external_id_source_idx" ON "listings" USING btree ("external_id","source");--> statement-breakpoint
CREATE INDEX "listings_city_idx" ON "listings" USING btree ("city");--> statement-breakpoint
CREATE INDEX "listings_price_idx" ON "listings" USING btree ("price");--> statement-breakpoint
CREATE INDEX "listings_price_type_idx" ON "listings" USING btree ("price_type");--> statement-breakpoint
CREATE INDEX "listings_property_type_idx" ON "listings" USING btree ("property_type");--> statement-breakpoint
CREATE INDEX "listings_status_idx" ON "listings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "listings_created_at_idx" ON "listings" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "listings_lat_lng_idx" ON "listings" USING btree ("latitude","longitude");--> statement-breakpoint
CREATE INDEX "notifications_user_id_idx" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_read_idx" ON "notifications" USING btree ("read");--> statement-breakpoint
CREATE INDEX "notifications_created_at_idx" ON "notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "scrape_jobs_source_idx" ON "scrape_jobs" USING btree ("source");--> statement-breakpoint
CREATE INDEX "scrape_jobs_status_idx" ON "scrape_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "scrape_jobs_started_at_idx" ON "scrape_jobs" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "social_posts_video_id_idx" ON "social_posts" USING btree ("video_id");--> statement-breakpoint
CREATE INDEX "social_posts_platform_idx" ON "social_posts" USING btree ("platform");--> statement-breakpoint
CREATE INDEX "social_posts_status_idx" ON "social_posts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "social_posts_scheduled_at_idx" ON "social_posts" USING btree ("scheduled_at");--> statement-breakpoint
CREATE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "users_oauth_idx" ON "users" USING btree ("oauth_provider","oauth_id");--> statement-breakpoint
CREATE INDEX "video_jobs_source_idx" ON "video_jobs" USING btree ("source");--> statement-breakpoint
CREATE INDEX "video_jobs_source_url_idx" ON "video_jobs" USING btree ("source_url");--> statement-breakpoint
CREATE INDEX "video_jobs_requested_by_idx" ON "video_jobs" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "video_jobs_status_idx" ON "video_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "video_jobs_created_at_idx" ON "video_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "videos_listing_id_idx" ON "videos" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "videos_requested_by_idx" ON "videos" USING btree ("requested_by");--> statement-breakpoint
CREATE INDEX "videos_status_idx" ON "videos" USING btree ("status");--> statement-breakpoint
CREATE INDEX "videos_created_at_idx" ON "videos" USING btree ("created_at");