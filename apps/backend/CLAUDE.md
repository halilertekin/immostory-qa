# DakDak Backend - NestJS API

Backend API for the DakDak real estate automation platform. Built with NestJS, TypeScript, and Drizzle ORM.

## Overview

The backend is a NestJS-based REST API that handles:
- User authentication and authorization (JWT)
- Real estate listing management
- Video generation jobs (URL scraping, AI processing)
- Social media post management
- n8n workflow integration
- Web scraping with Puppeteer
- Multi-tier rate limiting

## Technology Stack

- **Framework**: NestJS 10
- **Language**: TypeScript 5
- **Database**: PostgreSQL with Drizzle ORM
- **Cache**: Redis (ioredis)
- **Message Queue**: RabbitMQ (amqplib)
- **Testing**: Vitest
- **Scraping**: Puppeteer
- **Video**: FFmpeg (fluent-ffmpeg)

## Development Commands

Run from `/Users/halil/code/habil/dakdak/apps/backend`:

```bash
# Development
npm run dev           # Start with --watch (hot reload)
npm run start         # Start production server
npm run start:debug   # Start with debugging
npm run start:prod    # Run compiled production build

# Building
npm run build         # Compile to dist/
npm run clean         # Remove dist/

# Testing
npm run test          # Run all tests
npm run test:watch    # Watch mode
npm run test:cov      # Coverage report
npm run test:ui       # Vitest UI

# Code Quality
npm run lint          # ESLint with auto-fix
npm run typecheck     # TypeScript validation
```

## Start Script (Standard)

```bash
./start.sh dev                 # Development modunda baslat
./start.sh prod                # Production modunda baslat
./start.sh up [mod]            # Docker Compose ile baslat
./start.sh down [mod]          # Docker Compose durdur
./start.sh restart [mod]       # Yeniden baslat
./start.sh logs [mod]          # Loglari goster
./start.sh status              # Durum kontrolu
./start.sh build               # Production build
./start.sh test                # Testleri calistir
./start.sh rebuild             # Cache olmadan rebuild
./start.sh cleanup             # Cache temizligi
./start.sh migrate [dev|prod]  # Database migration
./start.sh seed [mod]          # Database seed
```

## Project Structure

```
apps/backend/
├── src/
│   ├── main.ts                 # Application entry point
│   ├── app.module.ts           # Root module
│   ├── config/                 # Configuration files
│   │   ├── configuration.ts    # Environment config
│   │   └── validation.ts       # Joi validation schema
│   ├── database/               # Database layer
│   │   ├── database.module.ts
│   │   └── drizzle.service.ts
│   ├── common/                 # Shared utilities
│   │   ├── cache/              # Redis caching
│   │   ├── guards/             # Auth guards
│   │   ├── decorators/         # Custom decorators
│   │   └── filters/            # Exception filters
│   ├── modules/                # Feature modules
│   │   ├── auth/               # Authentication (JWT, OAuth)
│   │   ├── users/              # User management
│   │   ├── listings/           # Real estate listings
│   │   ├── videos/             # Video generation
│   │   ├── jobs/               # URL → video pipeline
│   │   ├── workflows/          # n8n integration
│   │   ├── social/             # Social media publishing
│   │   ├── notifications/      # User notifications
│   │   ├── queue/              # RabbitMQ
│   │   ├── scraper/            # Web scraping
│   │   ├── ai/                 # AI service integration
│   │   ├── higgsfield/         # Higgsfield.ai avatar generation
│   │   └── video-generator/    # FFmpeg video processing
│   └── health.controller.ts    # Health check endpoint
├── test/                       # Test setup files
├── vitest.config.ts           # Vitest configuration
├── nest-cli.json              # NestJS CLI config
└── tsconfig.json              # TypeScript config
```

## Key Configuration Files

### Main Configuration (`src/config/configuration.ts`)

**Server**
- `PORT` - Server port (default: 3000)
- `NODE_ENV` - Environment (development/production)

**Database**
- `DATABASE_URL` - PostgreSQL connection string

**Higgsfield.ai (Avatar Generation)**
- `HIGGSFIELD_API_KEY` - API key for Higgsfield.ai service
- `HIGGSFIELD_API_BASE_URL` - Base URL (default: https://api.higgsfield.ai/v1)
- `HIGGSFIELD_ENABLED` - Enable/disable avatar feature (default: true)
- `HIGGSFIELD_TIMEOUT_MS` - Request timeout in milliseconds (default: 30000)

**Cache & Queue**
- `REDIS_URL` - Redis connection (default: redis://localhost:6379)
- `RABBITMQ_URL` - RabbitMQ connection (default: amqp://localhost:5672)

**Authentication**
- `JWT_SECRET` - JWT signing secret (required)
- `JWT_EXPIRES_IN` - Access token TTL (default: 15m)
- `JWT_REFRESH_EXPIRES_IN` - Refresh token TTL (default: 7d)

**OAuth (Optional)**
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
- `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET`

**AI Services**
- `OPENROUTER_API_KEY` - LLM for story generation
- `ELEVENLABS_API_KEY` - Text-to-speech
- `OPENAI_API_KEY` - Optional fallback

**Video Jobs**
- `DISABLE_VIDEO_RENDERING` - Skip video generation (testing)
- `JOB_RATE_LIMIT_PER_DAY` - Max jobs per user per day (default: 10)
- `JOB_CACHE_HOURS` - Cache duration (default: 24h)
- `JOB_MIN_DURATION` / `JOB_MAX_DURATION` - Video duration limits
- `JOB_DEFAULT_DURATION` - Default duration (default: 45s)
- `JOB_MAX_IMAGES` - Maximum images per job (default: 20)

**Storage**
- `MINIO_ENDPOINT` / `MINIO_PORT` - MinIO host/port (preferred)
- `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` - MinIO credentials (preferred)
- `MINIO_BUCKET_NAME` - Bucket name (preferred)
- `MINIO_USE_SSL` - Use SSL for MinIO connection
- `MINIO_INIT_ON_BOOT` - Ensure bucket exists on boot
- `S3_BUCKET` - S3 bucket name
- `S3_REGION` - AWS region (default: eu-west-1)
- `S3_ACCESS_KEY` / `S3_SECRET_KEY` - S3 credentials
- `S3_ENDPOINT` - Custom endpoint (for R2, MinIO)

**n8n Integration**
- `N8N_WEBHOOK_URL` - Webhook endpoint (default: http://localhost:5678/webhook)
- `WEBHOOK_SECRET` - HMAC signature secret
- `ALLOWED_IPS` - Comma-separated allowed IPs for webhooks

## API Architecture

### Global Prefix & Versioning

All endpoints are prefixed with `/api` and versioned:
- Base URL: `http://localhost:3002/api`
- v1 endpoints: `/api/v1/*`

### API Versioning

URI-based versioning is enabled:
```typescript
// All controllers use v1 by default
@Controller({ path: 'users', version: '1' })
export class UsersController {}
```

### Security

**CORS** - Configured for frontend origins:
```typescript
// From main.ts
app.enableCors({
  origin: process.env.CORS_ORIGINS?.split(','),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'],
  allowedHeaders: [
    'Content-Type', 'Authorization', 'X-Webhook-Signature',
    'X-Webhook-Timestamp', 'Accept', 'Origin', 'X-Requested-With'
  ],
});
```

**Helmet** - Security headers:
```typescript
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));
```

**Rate Limiting** - Multi-tier throttling:
- `short`: 3 requests per second
- `medium`: 20 requests per 10 seconds
- `long`: 100 requests per minute

Applied globally via `APP_GUARD` in `app.module.ts`.

**Validation** - Global validation pipe:
```typescript
app.useGlobalPipes(new ValidationPipe({
  whitelist: true,              // Strip non-whitelisted properties
  forbidNonWhitelisted: true,   // Throw error if non-whitelisted
  transform: true,              // Transform types
  transformOptions: {
    enableImplicitConversion: true,
  },
}));
```

### Authentication

**JWT Strategy** - Passport-based authentication:
- Access tokens: Short-lived (15m default)
- Refresh tokens: Long-lived (7d default)
- Guards: `JwtAuthGuard` for protected routes

**Usage in Controllers**:
```typescript
@Controller('users')
export class UsersController {
  @UseGuards(JwtAuthGuard)
  @Get('me')
  getProfile(@Request() req) {
    return req.user;
  }
}
```

### Swagger Documentation

Available in development: `http://localhost:3002/docs`

Auto-generated from:
- `@ApiTags()` - Controller grouping
- `@ApiProperty()` - DTO property documentation
- `@ApiResponse()` - Response schemas

## Core Modules

### Auth Module (`src/modules/auth/`)

**Features**:
- JWT-based authentication
- Local strategy (email/password)
- OAuth integration (Google, Facebook - optional)
- Refresh token rotation

**Endpoints**:
- `POST /api/v1/auth/register` - User registration
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout

### Jobs Module (`src/modules/jobs/`)

**Video Generation Pipeline**:
1. **Preview** - `POST /api/v1/jobs/preview`
   - Accepts: `{ url: string }`
   - Scrapes listing data from URL
   - Returns: Preview with listing details, estimated duration

2. **Approve** - `POST /api/v1/jobs/:id/approve`
   - Accepts: `{ language?, style?, duration? }`
   - Creates video generation job
   - Queues processing via n8n

3. **Status** - `GET /api/v1/jobs/:id`
   - Returns: Job status, progress, video URL (when ready)

**Guardrails**:
- Rate limiting: X jobs per day per user
- Caching: Avoid duplicate jobs for same URL
- Duration limits: 30-60 seconds configurable
- Image limits: Maximum 20 images per video

### Listings Module (`src/modules/listings/`)

**Features**:
- CRUD operations for real estate listings
- Search by query string
- Nearby search (geolocation)
- Favorites management

**Endpoints**:
- `GET /api/v1/listings` - List all listings (paginated)
- `GET /api/v1/listings/:id` - Get listing by ID
- `GET /api/v1/listings?q=search` - Search listings
- `GET /api/v1/listings/nearby?lat=X&lng=Y&radius=Z` - Geospatial search

### Higgsfield Module (`src/modules/higgsfield/`)

**Features**:
- Avatar video generation using Higgsfield.ai API
- Text-to-speech avatar videos with lip synchronization
- Custom avatar upload support
- Avatar overlay compositing on property videos

**Endpoints**:
- `GET /api/v1/higgsfield/avatars` - Get list of available avatars
- `POST /api/v1/higgsfield/avatar` - Generate avatar video from script
- `POST /api/v1/higgsfield/avatars/custom` - Upload custom avatar image

**Integration**:
- Avatar generation is integrated into video generation pipeline
- Avatar videos are composited as overlay on property videos
- Position: Left or right bottom corner
- Scale: Configurable (0.5-1.0)

**Configuration**:
- `HIGGSFIELD_API_KEY` - Required API key
- `HIGGSFIELD_ENABLED` - Enable/disable feature (default: true)
- `HIGGSFIELD_TIMEOUT_MS` - Request timeout (default: 30000ms)

### Videos Module (`src/modules/videos/`)

**Features**:
- Request video generation for listings
- Check video processing status
- Delete videos

**Endpoints**:
- `POST /api/v1/videos/request` - Request video generation
- `GET /api/v1/videos` - List user's videos
- `GET /api/v1/videos/:id` - Get video details
- `GET /api/v1/videos/:id/status` - Check processing status
- `DELETE /api/v1/videos/:id` - Delete video

### Social Module (`src/modules/social/`)

**Features**:
- Create social media posts
- Schedule posts
- Publish to platforms (Meta, TikTok, YouTube, LinkedIn)
- Analytics tracking

**Endpoints**:
- `GET /api/v1/social/posts` - List posts
- `POST /api/v1/social/posts` - Create post
- `PUT /api/v1/social/posts/:id` - Update post
- `DELETE /api/v1/social/posts/:id` - Delete post
- `POST /api/v1/social/posts/:id/publish` - Publish/schedule post
- `GET /api/v1/social/analytics` - Get analytics

### Workflows Module (`src/modules/workflows/`)

**Features**:
- n8n webhook integration
- Webhook signature verification
- IP whitelist enforcement
- Workflow trigger management

**Security**:
- HMAC signature verification (`X-Webhook-Signature` header)
- Timestamp validation (`X-Webhook-Timestamp` header)
- IP whitelist (`ALLOWED_IPS` env var)

## Database Layer

### Drizzle ORM

**Configuration**: `src/database/drizzle.service.ts`

**Usage in Services**:
```typescript
@Injectable()
export class UsersService {
  constructor(private drizzle: DrizzleService) {}

  async findAll() {
    return this.drizzle.db.select().from(usersTable);
  }
}
```

### Schema Organization

Schemas are in `packages/database/src`:
- `schema/users.ts` - User tables
- `schema/listings.ts` - Listing tables
- `schema/videos.ts` - Video tables
- `schema/jobs.ts` - Job tables
- `schema/social.ts` - Social media tables

## Caching Strategy

### Redis Integration

**Cache Module**: `src/common/cache/`

**Usage**:
```typescript
@Injectable()
export class ListingsService {
  constructor(private cacheService: CacheService) {}

  async findOne(id: string) {
    // Try cache first
    const cached = await this.cacheService.get(`listing:${id}`);
    if (cached) return JSON.parse(cached);

    // Fetch from DB
    const listing = await this.drizzle.db.select()...

    // Cache for 1 hour
    await this.cacheService.set(`listing:${id}`, JSON.stringify(listing), 3600);
    return listing;
  }
}
```

## Message Queue (RabbitMQ)

### Queue Module

**Purpose**: Async job processing for video generation

**Usage**:
```typescript
@Injectable()
export class JobsService {
  constructor(private queueService: QueueService) {}

  async approveJob(jobId: string, options: JobOptions) {
    // Enqueue video generation job
    await this.queueService.publish('video-generation', {
      jobId,
      ...options
    });
  }
}
```

## Web Scraping

### Puppeteer Integration

**Scraper Module**: `src/modules/scraper/`

**Features**:
- Headless browser scraping
- Screenshot capture
- PDF generation
- JavaScript rendering

**Rate Limiting**:
- Configured via `SCRAPE_RATE_LIMIT` env var (default: 30 req/min)
- User agent customization via `SCRAPE_USER_AGENT`

## Testing

### Unit Tests

```bash
# Run all tests
npm run test

# Watch mode
npm run test:watch

# Coverage
npm run test:cov

# Vitest UI
npm run test:ui
```

### Test Configuration

**vitest.config.ts**:
- Environment: `node`
- Coverage with `c8`
- Setup file: `test/setup.ts`

### Writing Tests

```typescript
import { describe, it, expect } from 'vitest';
import { UsersService } from './users.service';

describe('UsersService', () => {
  it('should create user', async () => {
    const service = new UsersService(/* deps */);
    const user = await service.create({
      email: 'test@example.com',
      password: 'hashed',
      name: 'Test User'
    });
    expect(user).toHaveProperty('id');
  });
});
```

## Deployment

### Production Build

```bash
npm run build
npm run start:prod
```

### Environment Variables

Ensure all required variables are set:
- Database: `DATABASE_URL`
- Redis: `REDIS_URL`
- RabbitMQ: `RABBITMQ_URL`
- JWT: `JWT_SECRET`
- AI Services: `OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`
- Higgsfield.ai: `HIGGSFIELD_API_KEY` (optional, for avatar feature)

### Health Check

```bash
curl http://localhost:3002/api/health
```

## Common Patterns

### Service Pattern

```typescript
@Injectable()
export class ListingsService {
  constructor(
    private drizzle: DrizzleService,
    private cacheService: CacheService,
  ) {}

  async findAll(pagination: PaginationDto) {
    const cacheKey = `listings:${pagination.page}:${pagination.limit}`;
    const cached = await this.cacheService.get(cacheKey);

    if (cached) return JSON.parse(cached);

    const listings = await this.drizzle.db
      .select()
      .from(listingsTable)
      .limit(pagination.limit)
      .offset((pagination.page - 1) * pagination.limit);

    await this.cacheService.set(cacheKey, JSON.stringify(listings), 300);
    return listings;
  }
}
```

### Controller Pattern

```typescript
@Controller('listings')
export class ListingsController {
  constructor(private listingsService: ListingsService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async findAll(@Query() query: PaginationDto) {
    return this.listingsService.findAll(query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async findOne(@Param('id') id: string) {
    return this.listingsService.findOne(id);
  }
}
```

### DTO Validation

```typescript
import { IsString, IsEmail, MinLength } from 'class-validator';

export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  name: string;
}
```

## Troubleshooting

### Database Connection Issues

```bash
# Check DATABASE_URL format
echo $DATABASE_URL

# Test connection
psql $DATABASE_URL
```

### Redis Connection

```bash
# Test Redis connection
redis-cli -u $REDIS_URL ping
```

### RabbitMQ Connection

```bash
# Check RabbitMQ status
# Via docker
docker ps | grep rabbitmq

# Check logs
docker logs <rabbitmq-container>
```

### Port Conflicts

Default port: 3000
- Change via `PORT` env var
- Check for conflicts: `lsof -i :3000`

## Additional Resources

- Root documentation: `/Users/halil/code/habil/dakdak/CLAUDE.md`
- Frontend documentation: `/Users/halil/code/habil/dakdak/apps/web/CLAUDE.md`
- NestJS docs: https://docs.nestjs.com
- Drizzle docs: https://orm.drizzle.team
