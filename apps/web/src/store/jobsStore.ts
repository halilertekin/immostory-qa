import { create } from 'zustand';
import { jobsApi } from '@/lib/api';
import type { VideoJob, PreviewListing } from '@/lib/types';

type JobPayload = {
  url: string;
  attested: boolean;
  language?: string;
  style?: string;
  duration?: number;
};

type AvatarConfig = {
  enabled: boolean;
  provider?: 'heygen' | 'higgsfield' | 'falai' | 'klingai' | 'replicate';
  avatarId?: string;
  voiceId?: string;
  customAvatarImage?: string;
  position?: 'left' | 'right' | 'center' | 'fullscreen';
  scale?: number;
  backgroundType?: 'transparent' | 'blur' | 'brand' | 'custom';
  backgroundPath?: string;
};

type ApprovePayload = {
  language?: 'nl' | 'fr' | 'en';
  style?: string;
  duration?: number;
  voiceId?: string;
  renderEngine?: 'ffmpeg' | 'remotion';
  musicId?: string;
  musicVolume?: number;
  videoSettings?: {
    orientation: 'landscape' | 'portrait' | 'square';
    resolution: '720p' | '1080p' | '4k';
    fps: 24 | 30 | 60;
  };
  audioSettings?: {
    musicId?: string;
    musicVolume?: number;
    voiceVolume?: number;
    fadeInSeconds?: number;
    fadeOutSeconds?: number;
  };
  effectsSettings?: {
    defaultEffect?: string;
    effectsMode?: 'render' | 'ai_motion' | 'both';
  };
  introSettings?: {
    enabled: boolean;
    templateId?: string;
    customVideoPath?: string;
    duration?: number;
    transition?: 'fade' | 'slide' | 'zoom' | 'none';
  };
  outroSettings?: {
    enabled: boolean;
    templateId?: string;
    customVideoPath?: string;
    duration?: number;
    transition?: 'fade' | 'slide' | 'zoom' | 'none';
  };
  brandSettings?: {
    logoEnabled: boolean;
    logoPath?: string;
    logoPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
    logoOpacity?: number;
    logoScale?: number;
    watermarkEnabled: boolean;
    watermarkPath?: string;
    watermarkOpacity?: number;
    showInIntro?: boolean;
    showInOutro?: boolean;
    showInContent?: boolean;
  };
  avatar?: AvatarConfig;
  avatarConfig?: AvatarConfig; // New unified avatar config
};

type JobsState = {
  // Current job state
  job: VideoJob | null;
  lastJobId: string | null;
  loading: boolean;
  error: string;

  // Preview flow state
  previewLoading: boolean;
  previewData: PreviewListing | null;
  previewJobId: string | null;
  estimatedDuration: number;

  // Actions
  setError: (value: string) => void;
  setJob: (job: VideoJob | null) => void;
  clearPreview: () => void;

  // Legacy job flow
  submitJob: (payload: JobPayload) => Promise<void>;
  refreshJob: (id: string) => Promise<void>;

  // New preview/approve flow
  previewUrl: (url: string) => Promise<void>;
  approveJob: (options?: ApprovePayload) => Promise<void>;
  cancelJob: () => Promise<void>;
};

export const useJobsStore = create<JobsState>((set, get) => ({
  // Initial state
  job: null,
  lastJobId: null,
  loading: false,
  error: '',
  previewLoading: false,
  previewData: null,
  previewJobId: null,
  estimatedDuration: 0,

  // Actions
  setError: (value) => set({ error: value }),
  setJob: (job) =>
    set({
      job,
      lastJobId: job?.id ?? null,
    }),
  clearPreview: () =>
    set({
      previewData: null,
      previewJobId: null,
      estimatedDuration: 0,
      error: '',
    }),

  // Preview URL - scrape and show data for approval
  previewUrl: async (url: string) => {
    set({ previewLoading: true, error: '', previewData: null, previewJobId: null });
    try {
      const result = await jobsApi.preview(url);
      set({
        previewData: result.listing,
        previewJobId: result.jobId,
        estimatedDuration: result.estimatedDuration,
        previewLoading: false,
      });
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : '';
      const message =
        rawMessage.includes('Unauthorized')
          ? 'Giriş gerekli'
          : rawMessage.includes('Unsupported listing source')
            ? 'Desteklenmeyen ilan kaynağı. Desteklenenler: immoweb.be, zimmo.be, immoscoop.be'
            : rawMessage
              ? rawMessage
              : 'Önizleme yapılamadı';
      set({
        error: message,
        previewLoading: false,
      });
    }
  },

  // Approve previewed job and start generation
  approveJob: async (options?: ApprovePayload) => {
    const { previewJobId } = get();
    if (!previewJobId) {
      set({ error: 'Önce URL önizleme yapın' });
      return;
    }

    set({ loading: true, error: '' });
    try {
      const job = await jobsApi.approve(previewJobId, options);
      set({
        job,
        lastJobId: job.id,
        loading: false,
        previewData: null,
        previewJobId: null,
      });
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes('Unauthorized')
          ? 'Giriş gerekli'
          : error instanceof Error
            ? error.message
            : 'Onay başarısız';
      set({
        error: message,
        loading: false,
      });
    }
  },

  // Cancel previewed or pending job
  cancelJob: async () => {
    const { previewJobId, job } = get();
    const jobId = previewJobId || job?.id;
    if (!jobId) return;

    try {
      await jobsApi.cancel(jobId);
      set({
        job: null,
        previewData: null,
        previewJobId: null,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'İptal başarısız';
      set({ error: message });
    }
  },

  // Legacy: submit job directly
  submitJob: async (payload) => {
    set({ loading: true, error: '' });
    try {
      const created = await jobsApi.create(payload);
      set({
        job: created,
        lastJobId: created?.id ?? null,
        loading: false,
      });
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes('Unauthorized')
          ? 'Giriş gerekli'
          : error instanceof Error
            ? error.message
            : 'Job oluşturulamadı';
      set({
        error: message,
        loading: false,
      });
    }
  },

  // Refresh job status
  refreshJob: async (id) => {
    try {
      const updated = await jobsApi.getById(id);
      set({
        job: updated,
        lastJobId: updated?.id ?? id,
      });
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes('Unauthorized')
          ? 'Giriş gerekli'
          : error instanceof Error
            ? error.message
            : 'Job durumu okunamadı';
      set({ error: message });
    }
  },
}));
