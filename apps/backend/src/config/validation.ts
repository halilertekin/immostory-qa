import * as Joi from 'joi';

export const validationSchema = Joi.object({
  // Server
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),

  // Database
  DATABASE_URL: Joi.string().required(),

  // Redis
  REDIS_URL: Joi.string().default('redis://localhost:6379'),

  // RabbitMQ
  RABBITMQ_URL: Joi.string().default('amqp://localhost:5672'),

  // JWT
  JWT_SECRET: Joi.string().required().min(32),
  JWT_REFRESH_SECRET: Joi.string().required().min(32),
  JWT_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  // OAuth (optional)
  GOOGLE_CLIENT_ID: Joi.string().allow('').optional(),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').optional(),
  FACEBOOK_APP_ID: Joi.string().allow('').optional(),
  FACEBOOK_APP_SECRET: Joi.string().allow('').optional(),

  // n8n
  N8N_WEBHOOK_URL: Joi.string().default('http://localhost:5678/webhook'),

  // Webhook
  WEBHOOK_SECRET: Joi.string().required().min(32),
  ALLOWED_IPS: Joi.string().default('127.0.0.1'),

  // Signed file proxy URLs
  STORAGE_SIGNING_SECRET: Joi.string().allow('').optional().min(32),
  APP_URL: Joi.string().allow('').optional(),

  // AI Services (optional for development)
  OPENROUTER_API_KEY: Joi.string().allow('').optional(),
  OPENROUTER_TIMEOUT_MS: Joi.number().default(25000),
  OPENROUTER_MODEL: Joi.string().allow('').optional(),
  OPENROUTER_MODELS: Joi.string().allow('').optional(),
  ELEVENLABS_API_KEY: Joi.string().allow('').optional(),
  OPENAI_API_KEY: Joi.string().allow('').optional(),
  TTS_PROVIDER: Joi.string().allow('').optional(),
  GOOGLE_TTS_CREDENTIALS_JSON: Joi.string().allow('').optional(),
  GOOGLE_APPLICATION_CREDENTIALS: Joi.string().allow('').optional(),
  GOOGLE_TTS_PROJECT_ID: Joi.string().allow('').optional(),
  GOOGLE_TTS_VOICE_NL: Joi.string().allow('').optional(),
  GOOGLE_TTS_VOICE_FR: Joi.string().allow('').optional(),
  GOOGLE_TTS_VOICE_EN: Joi.string().allow('').optional(),
  GOOGLE_TTS_SPEAKING_RATE: Joi.number().optional(),
  GOOGLE_TTS_PITCH: Joi.number().optional(),
  MUSIC_CATALOG_JSON: Joi.string().allow('').optional(),
  MUSIC_DEFAULT_VOLUME: Joi.number().optional(),
  KLINGAI_ACCESS_KEY: Joi.string().allow('').optional(),
  KLINGAI_SECRET_KEY: Joi.string().allow('').optional(),
  KLINGAI_BASE_URL: Joi.string().allow('').optional(),
  KLINGAI_MODEL_NAME: Joi.string().allow('').optional(),
  KLINGAI_MODE: Joi.string().allow('').optional(),
  KLINGAI_DURATION_SECONDS: Joi.number().optional(),
  KLINGAI_TIMEOUT_MS: Joi.number().optional(),
  KLINGAI_POLL_INTERVAL_MS: Joi.number().optional(),
  KLINGAI_MAX_POLL_MS: Joi.number().optional(),
  KLINGAI_STATUS_ENDPOINT_TEMPLATE: Joi.string().allow('').optional(),
  KLINGAI_ENABLED: Joi.boolean().optional(),
  FAL_KEY: Joi.string().allow('').optional(),
  FAL_ENABLED: Joi.boolean().optional(),
  FAL_AVATAR_MODEL: Joi.string().allow('').optional(),
  FAL_AVATAR_VOICE: Joi.string().allow('').optional(),
  AVATAR_TIMEOUT_MS: Joi.number().optional(),

  // Cost tracking (optional, USD)
  COST_OPENROUTER_PER_1K_TOKENS_USD: Joi.number().optional(),
  COST_ELEVENLABS_PER_1K_CHARS_USD: Joi.number().optional(),
  COST_GOOGLE_TTS_PER_1M_CHARS_USD: Joi.number().optional(),
  COST_FAL_AVATAR_PER_MIN_USD: Joi.number().optional(),
  COST_HIGGSFIELD_AVATAR_PER_MIN_USD: Joi.number().optional(),
  COST_KLING_AVATAR_PER_MIN_USD: Joi.number().optional(),

  // Storage (optional for development)
  // Preferred MinIO envs (S3-compatible)
  MINIO_ENDPOINT: Joi.string().allow('').optional(),
  MINIO_PORT: Joi.number().optional(),
  MINIO_ACCESS_KEY: Joi.string().allow('').optional(),
  MINIO_SECRET_KEY: Joi.string().allow('').optional(),
  MINIO_BUCKET_NAME: Joi.string().allow('').optional(),
  MINIO_USE_SSL: Joi.boolean().default(false),
  MINIO_PUBLIC_URL: Joi.string().allow('').optional(),
  MINIO_PUBLIC_READ: Joi.boolean().default(false),
  MINIO_INIT_ON_BOOT: Joi.boolean().default(true),

  // Legacy S3_* envs (deprecated; kept for backwards compatibility)
  S3_BUCKET: Joi.string().default('dakdak-media'),
  S3_REGION: Joi.string().default('eu-west-1'),
  S3_ACCESS_KEY: Joi.string().allow('').optional(),
  S3_SECRET_KEY: Joi.string().allow('').optional(),
  S3_ENDPOINT: Joi.string().allow('').optional(),

  // CORS
  CORS_ORIGINS: Joi.string().default('http://localhost:3001,http://localhost:3000,http://localhost:3233'),

  // Scraping
  SCRAPE_RATE_LIMIT: Joi.number().default(30),
  SCRAPE_USER_AGENT: Joi.string().optional(),
  SCRAPE_ACCEPT_LANGUAGE: Joi.string().optional(),
  SCRAPE_PROVIDER: Joi.string()
    .valid('auto', 'puppeteer', 'crawlee', 'http', 'scrapingbee', 'zenrows', 'custom', 'apify')
    .default('auto'),
  SCRAPE_PROVIDER_URL: Joi.string().allow('').optional(),
  SCRAPE_PROVIDER_HEADERS: Joi.string().allow('').optional(),
  SCRAPINGBEE_API_KEY: Joi.string().allow('').optional(),
  ZENROWS_API_KEY: Joi.string().allow('').optional(),
  SCRAPE_HTTP_TIMEOUT_MS: Joi.number().default(25000),
  APIFY_API_KEY: Joi.string().allow('').optional(),
  APIFY_ACTOR_ID: Joi.string().allow('').optional().default('apify/web-scraper'),
  APIFY_TIMEOUT_MS: Joi.number().default(60000),
  APIFY_USE_PROXY: Joi.boolean().default(true),

  // Video Jobs
  DISABLE_VIDEO_RENDERING: Joi.boolean().default(false),
  JOB_RATE_LIMIT_PER_DAY: Joi.number().default(10),
  JOB_CACHE_HOURS: Joi.number().default(24),
  SIGNED_URL_TTL_HOURS: Joi.number().default(24),
  ASSET_RETENTION_DAYS: Joi.number().default(90),
  SCRAPE_DATA_RETENTION_HOURS: Joi.number().default(24),
  JOB_MIN_DURATION: Joi.number().default(30),
  JOB_MAX_DURATION: Joi.number().default(60),
  JOB_DEFAULT_DURATION: Joi.number().default(45),
  JOB_MAX_IMAGES: Joi.number().default(20),
  JOB_MIN_IMAGE_SECONDS: Joi.number().default(3),
  JOB_MIN_VIDEO_SECONDS: Joi.number().default(30),
  JOB_COVER_SECONDS: Joi.number().default(2.5),
  JOB_TRANSITION_SECONDS: Joi.number().default(0.6),
  JOB_FADE_SECONDS: Joi.number().default(0.6),
  JOB_USE_ALL_IMAGES: Joi.boolean().default(true),
});
