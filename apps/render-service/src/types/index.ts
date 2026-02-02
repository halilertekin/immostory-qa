/**
 * Shared types for ImmoStory Render Service
 * These types are copied from @dakdak/shared to maintain isolation
 */

export enum JobStatus {
  Pending = 'pending',
  GeneratingStory = 'generating-story',
  Approved = 'approved',
  Processing = 'processing',
  Completed = 'completed',
  Failed = 'failed',
  Cancelled = 'cancelled',
}

export interface JobMetadata {
  renderEngine?: 'remotion' | 'ffmpeg';
  voiceId?: string;
  musicId?: string;
  musicVolume?: number;
  avatarConfig?: AvatarConfig;
  duration?: number;
  style?: string;
  language?: string;
  storyStyle?: string;
  motionProfile?: string;
  timings?: {
    generationStartedAtMs?: number;
    renderStartedAtMs?: number;
    completedAtMs?: number;
  };
  error?: string;
}

export interface AvatarConfig {
  enabled: boolean;
  avatarId?: string;
  customAvatarImage?: string;
  position: 'left' | 'right';
  scale: number;
}

export interface Listing {
  id: string;
  title: string;
  description?: string;
  price?: number;
  address?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  livingArea?: number;
  images?: string[];
  features?: string[];
  url?: string;
  source?: string;
  latitude?: number;
  longitude?: number;
}

export interface VideoJob {
  id: string;
  listingId?: string;
  status: JobStatus;
  language: string;
  style: string;
  duration: number;
  metadata?: JobMetadata;
  videoUrl?: string;
  signedUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}
