# ImmoStory Render Service

Isolated video rendering service for the ImmoStory real estate platform.

## Overview

This service handles video rendering operations separately from the main API backend, providing:
- **Resource isolation**: Heavy CPU/memory operations don't affect API performance
- **Independent scaling**: Auto-scale based on queue depth
- **Worker pool management**: Parallel rendering support with configurable workers
- **Better resilience**: Render failures don't crash the main API

## Architecture (Phase 2 Completed ✅)

```
┌─────────────────────────────────────────┐
│  Main API (Backend) - Port 3234            │
│  ↓ Publish to RabbitMQ                    │
└─────────────────────────────────────────┘
                  ↓
┌─────────────────────────────────────────┐
│  Render Service (This App) - Port 4000    │
│  ┌───────────────────────────────────┐   │
│  │ RenderServiceConsumer              │   │
│  │   ↓ Consume from render-jobs queue │   │
│  │ RenderManager                     │   │
│  │   ↓                                │   │
│  │ WorkerPool (2-4 workers)           │   │
│  │   ├─ Worker 1 (idle/busy)           │   │
│  │   ├─ Worker 2 (idle/busy)           │   │
│  │   └─ Workers 3-N (on-demand)        │   │
│  │   ↓                                │   │
│  │ RenderManager.executeRender()       │   │
│  │   ↓                                │   │
│  │ TODO: Remotion/FFmpeg render        │   │
│  └───────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

## Architecture (Phase 6 Completed ✅)

### Core Services

**WorkerPool** (`src/render/worker-pool.service.ts`)
- Manages worker lifecycle (create, acquire, release, shutdown)
- Configurable concurrency limits (maxConcurrent, maxWorkers)
- Worker pooling with queue management
- Resource monitoring (memory usage, render count)
- Graceful shutdown with cleanup

**RenderManager** (`src/render/render.service.ts`)
- Orchestrates render job execution
- Worker acquisition and release via WorkerPool
- Render time tracking and metrics collection
- Active render management and cancellation
- Average render time calculation

**RenderService** (`src/render/render.service.ts`)
- Main service interface for rendering operations
- Delegates to RenderManager for execution
- Provides health and metrics endpoints
- Worker statistics retrieval
- Idle worker cleanup for resource optimization

**RenderServiceConsumer** (`src/queue/render.consumer.ts`)
- RabbitMQ consumer for `render-jobs` queue
- Queue message processing interface
- Job validation and execution
- Retry and dead letter queue support (TODO)

## API Endpoints

### Health & Metrics

- `GET /health` - Basic health check
- `GET /health/deep` - Deep health check with dependencies
- `GET /health/metrics` - Service metrics (uptime, memory, CPU)

### Internal Render API

- `GET /internal/render/health` - Render service health with worker stats
- `GET /internal/render/metrics` - Detailed render metrics
  - Active renders, available workers, queue depth
  - Average render time, uptime
- `POST /internal/render/trigger` - Trigger render (admin/testing only)
  ```json
  {
    "jobId": "550e8400-e29b-41d4-a716-446655440000",
    "style": "landscape",
    "duration": 45,
    "renderer": "remotion",
    "language": "nl",
    "avatarConfig": {
      "enabled": true,
      "position": "right",
      "scale": 0.7
    }
  }
  ```
- `DELETE /internal/render/jobs/:id` - Cancel active render

## Worker Pool Features

- **Dynamic Scaling**: Workers created on-demand up to maxWorkers limit
- **Queue Management**: Waiting tasks queued when all workers busy
- **Resource Tracking**: Memory usage and render count per worker
- **Health Monitoring**: Worker health checks and graceful shutdown
- **Statistics**: Active/idle/busy worker counts

## Environment Variables

```bash
# Service Configuration
PORT=4000
NODE_ENV=development

# Database (shared)
DATABASE_URL=postgresql://...

# RabbitMQ (shared)
RABBITMQ_URL=amqp://guest:guest@localhost:5672

# Render Service Config
RENDER_MAX_CONCURRENT=2      # Max parallel renders
RENDER_MAX_WORKERS=4          # Total worker pool size
RENDER_MAX_MEMORY_MB=4096      # Memory limit per worker
RENDER_WORKER_TIMEOUT=600000  # 10 minutes per render
RENDER_IDLE_TIMEOUT=300000    # 5 minutes before shutdown

# Remotion Config
REMOTION_CONCURRENCY=2         # Parallel frame rendering
REMOTION_MAX_MEMORY=4096      # Remotion memory limit

# Internal Auth
INTERNAL_API_TOKEN=change-me-in-production
```

## Development

```bash
# Install dependencies (from root)
pnpm install

# Build render service
pnpm build

# Start development server
pnpm start:dev

# Type check
pnpm typecheck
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

## Docker

```bash
# Build image
docker build -t immostory/render-service .

# Run with docker-compose
docker-compose -f docker-compose.render-service.yml up -d

# Run standalone
docker run -p 4000:4000 --env-file .env immostory/render-service
```

## Implementation Summary

**All 6 phases completed! ✅**

The render service is now fully functional with:
- ✅ Worker pool management
- ✅ Render orchestration
- ✅ Database integration
- ✅ Storage upload to MinIO
- ✅ RabbitMQ consumption
- ✅ Remotion + FFmpeg rendering

## File Structure

```
apps/render-service/
├── src/
│   ├── health/
│   │   ├── health.controller.ts
│   │   └── health.module.ts
│   ├── queue/
│   │   ├── render.consumer.ts         ✅ UPDATED (RabbitMQ + DB)
│   │   └── queue.module.ts            ✅ UPDATED
│   ├── jobs/
│   │   ├── jobs.service.ts            ✅ UPDATED (Storage upload)
│   │   └── jobs.module.ts             ✅ UPDATED
│   ├── storage/
│   │   ├── storage.service.ts         ✅ NEW (MinIO)
│   │   └── storage.module.ts          ✅ NEW
│   ├── database/
│   │   └── database.module.ts
│   ├── video-generator/
│   │   ├── video-generator.service.ts ✅ NEW (Orchestrator)
│   │   ├── remotion.service.ts        ✅ NEW (Remotion wrapper)
│   │   ├── ffmpeg.service.ts          ✅ NEW (FFmpeg fallback)
│   │   └── video-generator.module.ts  ✅ NEW
│   ├── render/
│   │   ├── worker-pool.service.ts     ✅ UPDATED (VideoGenerator)
│   │   ├── render-manager.service.ts   ✅ UPDATED (VideoGenerator)
│   │   ├── render.service.ts
│   │   ├── render.controller.ts
│   │   └── render.module.ts            ✅ UPDATED
│   ├── app.module.ts                  ✅ UPDATED
│   └── main.ts
├── remotion/                           ✅ COPIED (Remotion project)
│   ├── index.tsx
│   ├── ListingVideo.tsx
│   └── Root.tsx
├── .env.example                        ✅ NEW
├── dist/                               ✅ Built
├── Dockerfile
├── docker-compose.render-service.yml
├── package.json                         ✅ UPDATED
├── tsconfig.json
└── README.md                           ✅ UPDATED
```

## Monitoring

- **Health Check**: `curl http://localhost:4000/health`
- **Metrics**: `curl http://localhost:4000/health/metrics`
- **Worker Stats**: `curl http://localhost:4000/internal/render/health`

## Quick Start

### Local Development

```bash
# 1. Start infrastructure services (from project root)
cd /Users/halil/code/habil/immostory
pnpm docker:dev

# 2. Start render service
cd apps/render-service
./start.sh dev

# 3. Check health
curl http://localhost:4000/health
curl http://localhost:4000/health/deep
curl http://localhost:4000/internal/render/health
```

### Docker Deployment

```bash
cd apps/render-service
docker-compose -f docker-compose.render-service.yml up -d
```

### Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions.

## Testing

See [LOCAL_TEST.md](./LOCAL_TEST.md) for comprehensive testing guide.

## Monitoring & Debugging

### Health Endpoints

```bash
# Basic health
curl http://localhost:4000/health

# Deep health (includes DB, RabbitMQ, Storage)
curl http://localhost:4000/health/deep

# Render service health
curl http://localhost:4000/internal/render/health

# Render metrics
curl http://localhost:4000/internal/render/metrics

# Worker statistics
curl http://localhost:4000/internal/render/workers
```

### Logs

```bash
# Docker
docker-compose -f docker-compose.render-service.yml logs -f render-service

# Native
pnpm start:dev
```

## Configuration

### Feature Flag (Backend)

To enable render service in backend, set in `apps/backend/.env`:
```bash
RENDER_SERVICE_ENABLED=true
```

**Fallback behavior**:
- If `RENDER_SERVICE_ENABLED=true` but render service unavailable → Falls back to legacy queue
- If `RENDER_SERVICE_ENABLED=false` → Uses legacy queue directly

### Environment Variables

See `.env.example` for all available configuration options.

## Architecture Summary

**All 6 phases completed! ✅**

The render service is now fully functional with:
- ✅ Worker pool management (Phase 2)
- ✅ Render orchestration (Phase 2)
- ✅ Database integration (Phase 4)
- ✅ Storage upload to MinIO (Phase 5)
- ✅ RabbitMQ consumption (Phase 4)
- ✅ Remotion + FFmpeg rendering (Phase 6)
- ✅ API Integration with feature flag (Phase 3)
- ✅ Docker deployment configuration (Phase 7)

## Documentation

- [DEPLOYMENT.md](./DEPLOYMENT.md) - Production deployment guide
- [LOCAL_TEST.md](./LOCAL_TEST.md) - Local testing scenarios
