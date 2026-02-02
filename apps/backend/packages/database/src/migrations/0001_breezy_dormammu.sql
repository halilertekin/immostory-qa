ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "privacy_accepted_at" timestamp;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "terms_version" varchar(50);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "privacy_version" varchar(50);--> statement-breakpoint
ALTER TABLE "video_jobs" ADD COLUMN "preview_data" jsonb;--> statement-breakpoint
ALTER TABLE "video_jobs" ADD COLUMN "story_script" text;--> statement-breakpoint
ALTER TABLE "video_jobs" ADD COLUMN "audio_url" text;--> statement-breakpoint
ALTER TABLE "video_jobs" ADD COLUMN "subtitles_url" text;--> statement-breakpoint
ALTER TABLE "public"."video_jobs" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "public"."video_jobs" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."job_status";--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('pending', 'scraping', 'awaiting_approval', 'generating_story', 'generating_voice', 'generating_subtitles', 'rendering', 'uploading', 'completed', 'failed', 'cancelled');--> statement-breakpoint
ALTER TABLE "public"."video_jobs" ALTER COLUMN "status" SET DATA TYPE "public"."job_status" USING "status"::"public"."job_status";
--> statement-breakpoint
ALTER TABLE "public"."video_jobs" ALTER COLUMN "status" SET DEFAULT 'pending';