export const configuration = () => {
  // Best-effort parsing for legacy S3_* envs (used for MinIO/R2 style endpoints)
  // Prefer MINIO_* variables; fall back to S3_* only for backwards compatibility.
  // IMPORTANT: We should not expose storage endpoint URLs to end-users; serving is handled via backend routes.
  const s3Fallback = (() => {
    const raw = process.env.S3_ENDPOINT;
    if (!raw) return { endpoint: undefined as string | undefined, port: undefined as number | undefined, useSSL: false };
    try {
      const url = new URL(raw);
      const port =
        url.port !== ''
          ? parseInt(url.port, 10)
          : url.protocol === 'https:'
            ? 443
            : 80;
      return {
        endpoint: url.hostname,
        port: Number.isFinite(port) ? port : undefined,
        useSSL: url.protocol === 'https:',
      };
    } catch {
      // S3_ENDPOINT might be set without protocol (e.g. "minio:9000")
      const [host, portStr] = raw.split(':');
      const port = portStr ? parseInt(portStr, 10) : undefined;
      return {
        endpoint: host || undefined,
        port: port && Number.isFinite(port) ? port : undefined,
        useSSL: false,
      };
    }
  })();

  return ({

  // Server
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  // Database
  database: {
    url: process.env.DATABASE_URL,
  },

  // Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  // RabbitMQ
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://localhost:5672',
  },

  // JWT
  jwt: {
    secret: process.env.JWT_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  // OAuth
  oauth: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
    facebook: {
      appId: process.env.FACEBOOK_APP_ID,
      appSecret: process.env.FACEBOOK_APP_SECRET,
    },
  },

  // n8n
  n8n: {
    webhookUrl: process.env.N8N_WEBHOOK_URL || 'http://localhost:5678/webhook',
  },

  // Webhook security
  webhook: {
    secret: process.env.WEBHOOK_SECRET,
    allowedIps: (process.env.ALLOWED_IPS || '127.0.0.1').split(','),
  },

  // AI Services
  ai: {
    openrouterApiKey: process.env.OPENROUTER_API_KEY,
    openrouterTimeoutMs: parseInt(process.env.OPENROUTER_TIMEOUT_MS || '25000', 10),
    elevenlabsApiKey: process.env.ELEVENLABS_API_KEY,
    openaiApiKey: process.env.OPENAI_API_KEY,
    replicateApiToken: process.env.REPLICATE_API_TOKEN,
    musicCatalogJson: process.env.MUSIC_CATALOG_JSON,
    musicDefaultVolume: process.env.MUSIC_DEFAULT_VOLUME,
    googleTts: {
      credentialsJson: process.env.GOOGLE_TTS_CREDENTIALS_JSON,
      projectId: process.env.GOOGLE_TTS_PROJECT_ID,
      voiceNl: process.env.GOOGLE_TTS_VOICE_NL,
      voiceFr: process.env.GOOGLE_TTS_VOICE_FR,
      voiceEn: process.env.GOOGLE_TTS_VOICE_EN,
      speakingRate: process.env.GOOGLE_TTS_SPEAKING_RATE,
      pitch: process.env.GOOGLE_TTS_PITCH,
    },
  },

  // Storage (MinIO)
  storage: {
    endpoint:
      process.env.MINIO_ENDPOINT ||
      s3Fallback.endpoint ||
      'localhost',
    port:
      (process.env.MINIO_PORT ? parseInt(process.env.MINIO_PORT, 10) : undefined) ||
      s3Fallback.port ||
      9000,
    accessKey: process.env.MINIO_ACCESS_KEY || process.env.S3_ACCESS_KEY || 'minioadmin',
    secretKey: process.env.MINIO_SECRET_KEY || process.env.S3_SECRET_KEY || 'minioadmin',
    bucket: process.env.MINIO_BUCKET_NAME || process.env.S3_BUCKET || 'immostory',
    useSSL:
      process.env.MINIO_USE_SSL === 'true' ||
      ((process.env.MINIO_USE_SSL === undefined || process.env.MINIO_USE_SSL === '') &&
        !!s3Fallback.useSSL),
    publicUrl: process.env.MINIO_PUBLIC_URL,
    publicRead: process.env.MINIO_PUBLIC_READ === 'true',
    signingSecret: process.env.STORAGE_SIGNING_SECRET,
    initOnBoot: process.env.MINIO_INIT_ON_BOOT !== 'false',
  },

  // CORS
  cors: {
    origins: (process.env.CORS_ORIGINS || 'http://localhost:3001,http://localhost:3000,http://localhost:3233').split(','),
  },

  // Social Media OAuth
  social: {
    instagram: {
      clientId: process.env.INSTAGRAM_CLIENT_ID,
      clientSecret: process.env.INSTAGRAM_CLIENT_SECRET,
      redirectUri: process.env.INSTAGRAM_REDIRECT_URI,
    },
    facebook: {
      clientId: process.env.FACEBOOK_CLIENT_ID || process.env.META_APP_ID,
      clientSecret: process.env.FACEBOOK_CLIENT_SECRET || process.env.META_APP_SECRET,
      redirectUri: process.env.FACEBOOK_REDIRECT_URI,
    },
  },

  // Scraping
  scraping: {
    rateLimit: parseInt(process.env.SCRAPE_RATE_LIMIT || '30', 10),
    userAgent:
      process.env.SCRAPE_USER_AGENT ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    acceptLanguage: process.env.SCRAPE_ACCEPT_LANGUAGE || 'nl-BE,nl;q=0.9,en;q=0.8',
    provider: process.env.SCRAPE_PROVIDER || 'auto',
    providerUrl: process.env.SCRAPE_PROVIDER_URL,
    providerHeaders: process.env.SCRAPE_PROVIDER_HEADERS,
    scrapingBeeApiKey: process.env.SCRAPINGBEE_API_KEY,
    scraperApiKey: process.env.SCRAPERAPI_KEY,
    zenRowsApiKey: process.env.ZENROWS_API_KEY,
    httpTimeoutMs: parseInt(process.env.SCRAPE_HTTP_TIMEOUT_MS || '25000', 10),
    apifyApiKey: process.env.APIFY_API_KEY,
    apifyActorId: process.env.APIFY_ACTOR_ID || 'apify/web-scraper',
    apifyTimeoutMs: parseInt(process.env.APIFY_TIMEOUT_MS || '60000', 10),
    apifyUseProxy: process.env.APIFY_USE_PROXY !== 'false',
  },

  // Video Jobs
  jobs: {
    disableRendering: process.env.DISABLE_VIDEO_RENDERING === 'true',
    rateLimitPerDay: parseInt(process.env.JOB_RATE_LIMIT_PER_DAY || '10', 10),
    cacheHours: parseInt(process.env.JOB_CACHE_HOURS || '24', 10),
    signedUrlTtlHours: parseInt(process.env.SIGNED_URL_TTL_HOURS || '24', 10),
    assetRetentionDays: parseInt(process.env.ASSET_RETENTION_DAYS || '90', 10),
    scrapeDataRetentionHours: parseInt(process.env.SCRAPE_DATA_RETENTION_HOURS || '24', 10),
    duration: {
      min: parseInt(process.env.JOB_MIN_DURATION || '30', 10),
      max: parseInt(process.env.JOB_MAX_DURATION || '60', 10),
      default: parseInt(process.env.JOB_DEFAULT_DURATION || '45', 10),
    },
    maxImages: parseInt(process.env.JOB_MAX_IMAGES || '20', 10),
    minImageSeconds: parseFloat(process.env.JOB_MIN_IMAGE_SECONDS || '3'),
    minVideoSeconds: parseInt(process.env.JOB_MIN_VIDEO_SECONDS || '30', 10),
    coverSeconds: parseFloat(process.env.JOB_COVER_SECONDS || '2.5'),
    transitionSeconds: parseFloat(process.env.JOB_TRANSITION_SECONDS || '0.6'),
    fadeSeconds: parseFloat(process.env.JOB_FADE_SECONDS || '0.6'),
    useAllImages: process.env.JOB_USE_ALL_IMAGES !== 'false',
    progressTimeoutMinutes: parseInt(process.env.JOB_PROGRESS_TIMEOUT_MINUTES || '30', 10),
  },
});
};
