# Render Service Deployment Guide

## Prerequisites

- Docker and Docker Compose installed
- PostgreSQL database running
- RabbitMQ running
- MinIO/S3 storage running

## Quick Start (Local Development)

### 1. Start Infrastructure Services

```bash
# From project root
cd /Users/halil/code/habil/immostory
pnpm docker:dev
```

This starts:
- PostgreSQL on port 5432
- RabbitMQ on port 5672
- Redis on port 6379
- MinIO on port 9000

### 2. Start Backend API

```bash
cd /Users/halil/code/habil/immostory/apps/backend
pnpm start:dev
```

Backend will start on port 3002.

### 3. Start Render Service

```bash
cd /Users/halil/code/habil/immostory/apps/render-service
./start.sh dev
```

Render service will start on port 4000.

### 4. Enable Render Service Feature Flag

In backend `.env`:
```bash
RENDER_SERVICE_ENABLED=true
```

Restart backend after changing this flag.

## Production Deployment

### Option 1: Docker Compose (Recommended)

```bash
cd /Users/halil/code/habil/immostory/apps/render-service

# Build and start
docker-compose -f docker-compose.render-service.yml up -d

# View logs
docker-compose -f docker-compose.render-service.yml logs -f

# Stop
docker-compose -f docker-compose.render-service.yml down
```

### Option 2: Standalone Docker

```bash
# Build image
docker build -t immostory/render-service:latest .

# Run container
docker run -d \
  --name immostory-render-service \
  -p 4000:4000 \
  --env-file .env \
  --network immostory-network \
  immostory/render-service:latest
```

### Option 3: Native Node.js

```bash
# Install dependencies
pnpm install --frozen-lockfile

# Build
pnpm build

# Start production server
NODE_ENV=production PORT=4000 node dist/main.js
```

## Environment Variables

### Required Variables

```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/immostory

# RabbitMQ
RABBITMQ_URL=amqp://user:pass@host:5672/vhost

# MinIO/S3
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET_NAME=immostory-media
MINIO_USE_SSL=false
```

### Optional Variables

```bash
# Render Service Configuration
RENDER_MAX_CONCURRENT=2
RENDER_MAX_WORKERS=4
RENDER_MAX_MEMORY_MB=4096
RENDER_WORKER_TIMEOUT=600000
RENDER_IDLE_TIMEOUT=300000

# Remotion Configuration
REMOTION_CONCURRENCY=2
REMOTION_MAX_MEMORY=4096

# Internal API Auth
INTERNAL_API_TOKEN=change-me-in-production
```

## Health Checks

```bash
# Basic health check
curl http://localhost:4000/health

# Deep health check (includes dependencies)
curl http://localhost:4000/health/deep

# Metrics
curl http://localhost:4000/health/metrics

# Render service health
curl http://localhost:4000/internal/render/health
```

## Testing End-to-End

### 1. Create a Test Job via Backend API

```bash
curl -X POST http://localhost:3002/api/v1/jobs/preview \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "url": "https://www.immoweb.be/en/listing/..."
  }'
```

### 2. Approve the Job

```bash
curl -X POST http://localhost:3002/api/v1/jobs/JOB_ID/approve \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "style": "landscape",
    "duration": 45,
    "renderer": "remotion"
  }'
```

### 3. Monitor Render Service

```bash
# Check render service health
curl http://localhost:4000/internal/render/health

# Check render metrics
curl http://localhost:4000/internal/render/metrics

# Check worker stats
curl http://localhost:4000/internal/render/workers
```

## Troubleshooting

### Render Service Not Starting

1. Check if port 4000 is available:
```bash
lsof -i :4000
```

2. Check environment variables:
```bash
cat .env | grep -E "(DATABASE_URL|RABBITMQ_URL|MINIO_)"
```

3. Check logs:
```bash
# Docker
docker-compose -f docker-compose.render-service.yml logs -f

# Native
pnpm start:dev
```

### Jobs Not Processing

1. Check RabbitMQ connection:
```bash
curl http://localhost:4000/health/deep
```

2. Check if consumer is running:
```bash
curl http://localhost:4000/internal/render/health
```

3. Check RabbitMQ queue:
```bash
# Access RabbitMQ management UI
open http://localhost:15672
```

### FFmpeg Not Working

1. Check if FFmpeg is installed:
```bash
ffmpeg -version
```

2. In Docker, FFmpeg is pre-installed. If missing, rebuild image.

## Monitoring

### Logs

```bash
# Render service logs
docker-compose -f docker-compose.render-service.yml logs -f render-service

# Backend logs
cd ../backend && pnpm start:dev
```

### Metrics

- **Active Renders**: Number of currently running renders
- **Available Workers**: Number of idle workers
- **Queue Depth**: Number of jobs waiting
- **Average Render Time**: Mean time per render
- **Uptime**: Service uptime in milliseconds

## Scaling

### Horizontal Scaling

Run multiple instances:

```bash
docker-compose -f docker-compose.render-service.yml up -d --scale render-service=3
```

Each instance will consume from the same RabbitMQ queue.

### Vertical Scaling

Adjust resource limits in `docker-compose.render-service.yml`:

```yaml
deploy:
  resources:
    limits:
      cpus: '4.0'
      memory: 16G
```

## Security Notes

1. **INTERNAL_API_TOKEN**: Always use a strong, random token in production
2. **MinIO Credentials**: Rotate regularly and use IAM policies where possible
3. **Database URLs**: Use SSL connections in production
4. **RabbitMQ**: Use SSL/TLS for production deployments

## Backup and Recovery

### Database Backups

Render service uses the shared database. Backups are managed by the main database backup strategy.

### Storage Backups

Videos are stored in MinIO. Configure MinIO versioning or backup policies.

## Performance Tuning

### Render Service

- Increase `RENDER_MAX_CONCURRENT` for more parallel renders
- Increase `RENDER_MAX_WORKERS` for larger worker pool
- Adjust `REMOTION_CONCURRENCY` for frame-level parallelism

### Resource Limits

Monitor memory usage and adjust limits accordingly:

```bash
docker stats immostory-render-service
```
