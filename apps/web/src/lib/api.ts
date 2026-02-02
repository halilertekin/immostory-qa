/**
 * API Client for ImmoStory Backend
 * Handles all HTTP communication with the NestJS backend API
 */

import type { Listing, Notification, SocialPost, Video, VideoJob } from './types';

const normalizeBaseUrl = (value: string) => value.replace(/\/$/, '');

const LOCAL_API_DEFAULT = 'http://localhost:3234/api/v1';
const PROD_API_DEFAULT = 'https://api.immostory.be/api/v1';

const resolveApiBaseUrls = () => {
  const urls: string[] = [];
  const envBaseUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envBaseUrl) urls.push(normalizeBaseUrl(envBaseUrl));

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    if (isLocal) {
      urls.push(LOCAL_API_DEFAULT, PROD_API_DEFAULT);
    } else {
      urls.push(PROD_API_DEFAULT, LOCAL_API_DEFAULT);
    }
  } else {
    if (process.env.NODE_ENV === 'production') {
      urls.push(PROD_API_DEFAULT, LOCAL_API_DEFAULT);
    } else {
      urls.push(LOCAL_API_DEFAULT, PROD_API_DEFAULT);
    }
  }

  return Array.from(new Set(urls));
};

const API_BASE_URLS = resolveApiBaseUrls();

export interface ApiResponse<T> {
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    hasNext?: boolean;
    hasPrev?: boolean;
    unreadCount?: number;
  };
}

export interface ApiError {
  statusCode: number;
  message: string;
  error?: string;
}

export type JsonObject = Record<string, unknown>;

function buildSearchParams(params: Record<string, unknown>): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) sp.append(key, String(item));
      continue;
    }
    sp.set(key, String(value));
  }
  return sp;
}

/**
 * Generic API client with error handling
 */
class ApiClient {
  private baseUrl: string;
  private baseUrls: string[];
  private token: string | null = null;

  constructor(baseUrls: string | string[]) {
    const list = Array.isArray(baseUrls) ? baseUrls : [baseUrls];
    this.baseUrls = list.length > 0 ? list : [LOCAL_API_DEFAULT];
    this.baseUrl = this.baseUrls[0];
  }

  /**
   * Set authentication token
   */
  setToken(token: string) {
    this.token = token;
  }

  /**
   * Get authentication token from localStorage
   */
  getToken(): string | null {
    if (this.token) return this.token;

    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('auth_token');
      if (stored) {
        this.token = stored;
        return stored;
      }
    }
    return null;
  }

  /**
   * Clear authentication token
   */
  clearToken() {
    this.token = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_token');
    }
  }

  /**
   * Make API request with proper headers and error handling
   */
  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = this.getToken();

    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    const body = options.body as unknown;
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    if (!isFormData && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const config: RequestInit = {
      ...options,
      headers,
    };

    const networkFailures: string[] = [];

    for (const baseUrl of this.baseUrls) {
      try {
        const response = await fetch(`${baseUrl}${endpoint}`, config);

        // Handle 401 Unauthorized
        if (response.status === 401) {
          // Try to refresh token if available
          if (typeof window !== 'undefined') {
            const refreshToken = localStorage.getItem('refresh_token');
            if (refreshToken) {
              try {
                // Call refresh endpoint directly to avoid circular interceptors
                const refreshResponse = await fetch(`${baseUrl}/auth/refresh`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ refreshToken }),
                });

                if (refreshResponse.ok) {
                  const data = (await refreshResponse.json()) as {
                    accessToken: string;
                    refreshToken?: string;
                  };
                  this.setToken(data.accessToken);
                  localStorage.setItem('auth_token', data.accessToken);
                  if (data.refreshToken) {
                    localStorage.setItem('refresh_token', data.refreshToken);
                  }

                  // Retry original request with new token
                  return this.request<T>(endpoint, options);
                }
              } catch {
                // Refresh failed, fall through to logout
              }
            }
          }

          const shouldRedirect = !(
            endpoint.startsWith('/listings') || endpoint.startsWith('/jobs')
          );
          if (shouldRedirect) {
            this.clearToken();
            if (typeof window !== 'undefined') {
              localStorage.removeItem('refresh_token'); // Clear refresh token too
              window.location.href = '/auth/login';
            }
          }
          throw new Error('Unauthorized - Please login again');
        }

        // Handle other errors
        if (!response.ok) {
          let error: ApiError;
          try {
            const errorData = await response.json();
            error = {
              statusCode: errorData.statusCode || response.status,
              message: errorData.message || errorData.error || response.statusText,
              error: errorData.error,
            };
          } catch {
            error = {
              statusCode: response.status,
              message: response.statusText || 'An error occurred',
            };
          }
          
          // Create a more descriptive error message
          const errorMessage = JSON.stringify(error);
          throw new Error(errorMessage);
        }

        return await response.json();
      } catch (error) {
        if (error instanceof Error) {
          // Check for network errors (Failed to fetch, NetworkError, etc.)
          if (
            error.message === 'Failed to fetch' ||
            error.message.includes('NetworkError') ||
            error.message.includes('Network request failed') ||
            error.name === 'TypeError'
          ) {
            networkFailures.push(`${baseUrl}${endpoint}`);
            continue;
          }
          // Re-throw API errors (they already have proper formatting)
          throw error;
        }
        throw new Error('Network error occurred');
      }
    }

    // All URLs failed - create user-friendly error message
    const errorMessage = networkFailures.length > 0
      ? `Unable to connect to server. Tried: ${networkFailures.map(url => new URL(url).origin).join(', ')}. Please check your internet connection or backend availability.`
      : 'Network error: Unable to connect to server. Please check your internet connection.';
    
    throw new Error(errorMessage);
  }

  /**
   * GET request
   */
  async get<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET' });
  }

  /**
   * POST request
   */
  async post<T>(endpoint: string, data?: unknown): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
    return this.request<T>(endpoint, {
      method: 'POST',
      body: data ? (isFormData ? data : JSON.stringify(data)) : undefined,
    });
  }

  /**
   * PUT request
   */
  async put<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  /**
   * DELETE request
   */
  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }

  /**
   * PATCH request
   */
  async patch<T>(endpoint: string, data?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: data ? JSON.stringify(data) : undefined,
    });
  }
}

// Export singleton instance
export const api = new ApiClient(API_BASE_URLS);

/**
 * Auth API endpoints
 */
export const authApi = {
  login: (email: string, password: string) =>
    api.post<{ accessToken: string; refreshToken: string }>('/auth/login', {
      email,
      password,
    }),

  register: (data: {
    name: string;
    email: string;
    password: string;
    termsAccepted: boolean;
    privacyAccepted: boolean;
  }) =>
    api.post<{ accessToken: string; refreshToken: string }>('/auth/register', data),

  refresh: (refreshToken: string) =>
    api.post<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
      refreshToken,
    }),

  logout: () => api.post('/auth/logout'),

  me: () => api.get<{ id: string; email: string; name: string }>('/users/me'),
};

/**
 * Listings API endpoints
 */
export const listingsApi = {
  getAll: (params?: { page?: number; limit?: number; q?: string; search?: string }) => {
    if (!params) {
      return api.get<ApiResponse<Listing[]>>('/listings');
    }
    const query = new URLSearchParams();
    if (params.page) query.set('page', String(params.page));
    if (params.limit) query.set('limit', String(params.limit));
    const q = params.q || params.search;
    if (q) query.set('q', q);
    return api.get<ApiResponse<Listing[]>>(`/listings?${query.toString()}`);
  },

  getById: (id: string) => api.get<Listing>(`/listings/${id}`),

  search: (query: string) =>
    api.get<ApiResponse<Listing[]>>(`/listings?q=${encodeURIComponent(query)}`),

  nearby: (lat: number, lng: number, radius = 10) =>
    api.get<ApiResponse<Listing[]>>(
      `/listings/nearby?lat=${lat}&lng=${lng}&radius=${radius}`
    ),
};

/**
 * Videos API endpoints
 */
export const videosApi = {
  create: (data: { listingId: string; language?: string; style?: string }) =>
    api.post<unknown>('/videos/request', data),

  getAll: (params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<Video[]>>(
      `/videos${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  getById: (id: string) => api.get<Video>(`/videos/${id}`),

  getStatus: (id: string) => api.get<{ status: string }>(`/videos/${id}/status`),

  delete: (id: string) => api.delete(`/videos/${id}`),
};

/**
 * Social API endpoints
 */
export const socialApi = {
  getPosts: (params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<SocialPost[]>>(
      `/social/posts${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  createPost: (data: {
    videoId: string;
    platform: string;
    postType: string;
    caption?: string;
    hashtags?: string[];
  }) => api.post<unknown>('/social/posts', data),

  updatePost: (id: string, data: { caption?: string; hashtags?: string[] }) =>
    api.put<unknown>(`/social/posts/${id}`, data),

  deletePost: (id: string) => api.delete(`/social/posts/${id}`),

  publishPost: (id: string, scheduledAt?: string) =>
    api.post<unknown>(`/social/posts/${id}/publish`, { scheduledAt }),

  getAnalytics: () => api.get<JsonObject>('/social/analytics'),
};

/**
 * Notifications API endpoints
 */
export const notificationsApi = {
  getAll: (params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<Notification[]>>(
      `/users/me/notifications${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  markAsRead: (id: string) =>
    api.put(`/users/me/notifications/${id}/read`),

  markAllAsRead: () => api.put('/users/me/notifications/read-all'),

  getUnreadCount: () => api.get<{ count: number }>('/users/me/notifications/unread-count'),
};

/**
 * AI API endpoints
 */
export const aiApi = {
  getVoices: () =>
    api.get<{
      data: Array<{ voiceId: string; name: string; language?: string; category?: string; previewUrl?: string }>;
    }>('/ai/voices?usable=1'),
  getMusic: () =>
    api.get<{ data: Array<{ id: string; title: string; artist: string; mood: string }> }>('/ai/music'),
};

export type BrandAsset = {
  id: string;
  name: string;
  type: 'logo' | 'watermark' | 'intro_video' | 'outro_video';
  filePath: string;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
  metadata?: {
    width?: number;
    height?: number;
    duration?: number;
    format?: string;
    fileSize?: number;
  };
};

/**
 * Brand assets API endpoints
 */
export const brandApi = {
  getAssets: (type?: BrandAsset['type']) =>
    api.get<{ assets: BrandAsset[] }>(`/brand/assets${type ? `?type=${type}` : ''}`),
  uploadAsset: (data: {
    file: File;
    name: string;
    type: BrandAsset['type'];
    isDefault?: boolean;
  }) => {
    const formData = new FormData();
    formData.append('file', data.file);
    formData.append('name', data.name);
    formData.append('type', data.type);
    if (data.isDefault) formData.append('isDefault', 'true');
    return api.post<{ asset: BrandAsset }>('/brand/assets', formData);
  },
};

/**
 * Jobs API endpoints (URL -> video pipeline)
 */
export const jobsApi = {
  // Legacy create (direct job creation)
  create: (data: {
    url: string;
    attested: boolean;
    language?: string;
    style?: string;
    duration?: number;
  }) => api.post<VideoJob>('/jobs', data),

  // Create from existing listing (no re-scraping)
  createFromListing: (data: {
    listingId: string;
    attested: boolean;
    language?: 'nl' | 'fr' | 'en';
    style?: string;
    duration?: number;
    voiceId?: string;
    renderEngine?: 'ffmpeg' | 'remotion';
    musicId?: string;
    musicVolume?: number;
    avatar?: {
      enabled: boolean;
      avatarId?: string;
      customAvatarImage?: string;
      position?: 'left' | 'right';
      scale?: number;
    };
  }) => api.post<VideoJob>('/jobs/from-listing', data),

  getAll: (params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<VideoJob[]>>(
      `/jobs${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  getById: (id: string) => api.get<VideoJob>(`/jobs/${id}`),

  // New Preview/Approve flow
  preview: (url: string) =>
    api.post<{
      jobId: string;
      listing: {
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
      };
      estimatedDuration: number;
    }>('/jobs/preview', { url }),

  approve: (
    jobId: string,
    options?: {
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
      avatar?: {
        enabled: boolean;
        avatarId?: string;
        customAvatarImage?: string;
        position?: 'left' | 'right';
        scale?: number;
      };
      avatarConfig?: {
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
    }
  ) => api.post<VideoJob>(`/jobs/${jobId}/approve`, options || {}),

  cancel: (jobId: string) => api.post<unknown>(`/jobs/${jobId}/cancel`),

  retry: (jobId: string) => api.post<VideoJob>(`/jobs/${jobId}/retry`),

  delete: (jobId: string) => api.post<unknown>(`/jobs/${jobId}/delete`),

  // Admin maintenance
  getStuckJobs: (limit = 50) =>
    api.get<ApiResponse<VideoJob[]>>(`/jobs/admin/stuck?limit=${limit}`),

  getExpiredJobs: (limit = 50) =>
    api.get<ApiResponse<VideoJob[]>>(`/jobs/admin/expired?limit=${limit}`),

  cleanupStuck: () => api.post<{ stuckJobsCleared: number }>(`/jobs/cleanup/stuck`),

  cleanupExpired: () => api.post<{ signedUrlsCleared: number }>(`/jobs/cleanup/expired`),
};

/**
 * Users API endpoints
 */
export const usersApi = {
  getMe: () => api.get<JsonObject>('/users/me'),

  updateMe: (data: { name?: string; preferences?: unknown }) =>
    api.put<JsonObject>('/users/me', data),

  getFavorites: (params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<Listing[]>>(
      `/users/me/favorites${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  addFavorite: (listingId: string) =>
    api.post<unknown>(`/users/me/favorites`, { listingId }),

  removeFavorite: (id: string) => api.delete(`/users/me/favorites/${id}`),
};

/**
 * Higgsfield API endpoints (Avatar generation)
 */
export const higgsfieldApi = {
  getAvatars: () =>
    api.get<{ avatars: Array<{ id: string; name: string; language?: string; previewUrl?: string; category?: string }> }>(
      '/higgsfield/avatars'
    ),

  generateAvatar: (data: {
    script: string;
    language: 'nl' | 'fr' | 'en';
    avatarConfig: {
      avatarId?: string;
      customAvatarImage?: string;
      position: 'left' | 'right';
      scale: number;
    };
    duration?: number;
  }) =>
    api.post<{
      videoPath: string;
      duration: number;
      width: number;
      height: number;
      format: 'mp4';
    }>('/higgsfield/avatar', data),

  uploadCustomAvatar: (data: { image: string; filename: string }) =>
    api.post<{ avatarId: string }>('/higgsfield/avatars/custom', data),
};

/**
 * Storage API endpoints (MinIO integration)
 */
export const storageApi = {
  // Get presigned download URL for a video
  getVideoDownloadUrl: (jobId: string, filename?: string, expiresIn?: number) => {
    const params = new URLSearchParams();
    if (filename) params.set('filename', filename);
    if (expiresIn) params.set('expiresIn', String(expiresIn));
    const query = params.toString();
    return api.get<{ url: string; expiresAt: string }>(
      `/storage/videos/${jobId}/url${query ? `?${query}` : ''}`
    );
  },

  // Get presigned URL for a thumbnail
  getThumbnailUrl: (jobId: string, filename?: string) => {
    const params = new URLSearchParams();
    if (filename) params.set('filename', filename);
    const query = params.toString();
    return api.get<{ url: string; expiresAt: string }>(
      `/storage/thumbnails/${jobId}/url${query ? `?${query}` : ''}`
    );
  },

  // Get presigned upload URL
  getUploadUrl: (key: string, expiresIn?: number) => {
    const params = new URLSearchParams({ key });
    if (expiresIn) params.set('expiresIn', String(expiresIn));
    return api.get<{ url: string; expiresAt: string; key: string }>(
      `/storage/upload-url?${params.toString()}`
    );
  },

  // List files for a job
  listJobFiles: (jobId: string) =>
    api.get<{
      videos: Array<{ name: string; size: number; lastModified: string; url: string }>;
      thumbnails: Array<{ name: string; size: number; lastModified: string; url: string }>;
    }>(`/storage/files/${jobId}`),

  // Delete job files
  deleteJobFiles: (jobId: string) =>
    api.delete<{ deleted: number }>(`/storage/files/${jobId}`),
};

/**
 * Admin API endpoints (Superadmin only)
 */
export const adminApi = {
  // Stats
  getStats: () =>
    api.get<{
      totalUsers: number;
      totalAgents: number;
      totalJobs: number;
      totalVideos: number;
      totalCost: number;
      activeUsers: number;
      jobsThisMonth: number;
      costThisMonth: number;
    }>('/admin/stats'),

  // Users
  getUsers: (params?: { role?: string; page?: number; limit?: number }) =>
    api.get<ApiResponse<Array<{
      id: string;
      email: string;
      role: string;
      createdAt: string;
      _count?: {
        jobs?: number;
        listings?: number;
        videos?: number;
      };
    }>>>(
      `/admin/users${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  createUser: (data: { email: string; password: string; role: 'user' | 'agent' }) =>
    api.post<{ id: string; email: string; role: string }>('/admin/users', data),

  updateUserRole: (userId: string, role: string) =>
    api.patch<{ id: string; email: string; role: string }>(`/admin/users/${userId}`, { role }),

  deleteUser: (userId: string) =>
    api.delete<{ deleted: boolean }>(`/admin/users/${userId}`),

  // Costs
  getCosts: (params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<Array<{
      id: string;
      userId: string;
      user: { email: string };
      status: string;
      duration: number;
      estimatedCost: number;
      actualCost?: number;
      createdAt: string;
    }>>>(
      `/admin/costs${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  // Content
  getAllJobs: (params?: { page?: number; limit?: number; userId?: string }) =>
    api.get<ApiResponse<Array<{
      id: string;
      userId: string;
      user: { email: string };
      status: string;
      listingUrl: string;
      createdAt: string;
    }>>>(
      `/admin/jobs${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),

  getAllListings: (params?: { page?: number; limit?: number; userId?: string }) =>
    api.get<ApiResponse<Array<{
      id: string;
      userId: string;
      user: { email: string };
      title: string;
      price: number;
      createdAt: string;
    }>>>(
      `/admin/listings${params ? `?${buildSearchParams(params).toString()}` : ''}`
    ),
};
