# Local Testing Guide - Render Service Integration

## Overview

This guide covers testing the render service integration with the backend API locally before deploying to production.

## Architecture Flow

```
User Request
    ↓
Backend API (port 3234)
    ↓ [Feature Flag: RENDER_SERVICE_ENABLED]
    ├─ TRUE → RabbitMQ (render-jobs queue)
    │           ↓
    │       Render Service (port 4000)
    │           ↓
    │       Remotion/FFmpeg Rendering
    │           ↓
    │       MinIO Storage
    │           ↓
    │       Database Update (Job Completed)
    │
    └─ FALSE → Legacy Queue (video-generate)
                  ↓
              Fallback processing
```

## Prerequisites

### 1. Infrastructure Services Running

```bash
# From project root
cd /Users/halil/code/habil/immostory
pnpm docker:dev
```

This starts:
- PostgreSQL on port 5432
- RabbitMQ on port 5672 (management UI on port 15672)
- Redis on port 6379
- MinIO on port 9000 (console on port 9001)

### 2. Environment Files Configured

**Backend** (`apps/backend/.env`):
```bash
DATABASE_URL=postgresql://immostory:immostory_secure_2026@localhost:5432/immostory
RABBITMQ_URL=amqp://fenix_user:FenixRabbit2025_S3cur3%23MQ@localhost:5672/fenix
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET_NAME=immostory-media

# RENDER_SERVICE_ENABLED=false  # Start with FALSE (legacy mode)
RENDER_SERVICE_ENABLED=false    # Change to TRUE for render service
```

**Render Service** (`apps/render-service/.env`):
```bash
DATABASE_URL=postgresql://immostory:immostory_secure_2026@localhost:5432/immostory
RABBITMQ_URL=amqp://fenix_user:FenixRabbit2025_S3cur3%23MQ@localhost:5672/fenix
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET_NAME=immostory-media

PORT=4000
RENDER_MAX_CONCURRENT=2
RENDER_MAX_WORKERS=4
```

## Test Scenarios

### Scenario 1: Legacy Mode (Baseline)

**Purpose**: Verify existing functionality still works

1. **Ensure RENDER_SERVICE_ENABLED=false** in backend `.env`

2. **Start Backend Only**:
```bash
cd /Users/halil/code/habil/immostory/apps/backend
pnpm start:dev
```

3. **Test Job Creation**:
```bash
# Get auth token first
curl -X POST http://localhost:3234/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@immostory.be","password":"admin123"}'

# Save token from response

# Create job from URL
curl -X POST http://localhost:3234/api/v1/jobs/preview \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "url": "https://www.immoweb.be/en/classified/apartment-for-sale/brussels/1000/1234567"
  }'
```

4. **Approve Job**:
```bash
curl -X POST http://localhost:3234/api/v1/jobs/JOB_ID/approve \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "style": "landscape",
    "duration": 45,
    "language": "nl"
  }'
```

5. **Verify**: Check that job is processed via legacy queue

### Scenario 2: Render Service Mode (New)

**Purpose**: Test isolated render service integration

1. **Enable Render Service**:
```bash
# In apps/backend/.env
RENDER_SERVICE_ENABLED=true
```

2. **Restart Backend**:
```bash
# Stop backend (Ctrl+C) and restart
cd /Users/halil/code/habil/immostory/apps/backend
pnpm start:dev
```

3. **Start Render Service**:
```bash
cd /Users/halil/code/habil/immostory/apps/render-service
./start.sh dev
```

4. **Verify Services Running**:
```bash
# Backend health
curl http://localhost:3234/api/health

# Render service health
curl http://localhost:4000/health

# Render service deep health (checks DB, RabbitMQ)
curl http://localhost:4000/health/deep

# Render service worker stats
curl http://localhost:4000/internal/render/health
```

5. **Test Job Flow**:
```bash
# Create and approve job same as Scenario 1

# Monitor render service logs
# In render-service terminal, watch for:
# - "Consuming message from render-jobs queue"
# - "Rendering Remotion composition"
# - "Video uploaded to storage"
# - "Job completed"
```

6. **Check RabbitMQ**:
```bash
# Access RabbitMQ management UI
open http://localhost:15672
# Login: guest/guest or fenix_user/FenixRabbit2025_S3cur3#MQ

# Check queues:
# - render-jobs (should have messages when jobs are created)
# - video-generate (legacy queue, should be empty)
```

### Scenario 3: Fallback Testing

**Purpose**: Verify fallback when render service is unavailable

1. **With RENDER_SERVICE_ENABLED=true**, stop render service (Ctrl+C)

2. **Create and approve a job**

3. **Verify**: Job should fall back to legacy queue automatically

4. **Check logs**: Backend should log "Render service unavailable, falling back to legacy queue"

## Debugging Commands

### Check Service Status

```bash
# Backend
curl http://localhost:3234/api/health
curl http://localhost:3234/api/health/deep

# Render Service
curl http://localhost:4000/health
curl http://localhost:4000/health/deep
curl http://localhost:4000/internal/render/health
curl http://localhost:4000/internal/render/metrics
```

### Check Database

```bash
# Connect to PostgreSQL
psql postgresql://immostory:immostory_secure_2026@localhost:5432/immostory

# Check jobs
SELECT id, status, renderer, metadata->>'renderEngine' as engine
FROM video_jobs
ORDER BY created_at DESC
LIMIT 10;

# Check render service jobs
SELECT * FROM video_jobs
WHERE metadata->>'renderEngine' IS NOT NULL
ORDER BY created_at DESC;
```

### Check RabbitMQ Queues

```bash
# List queues
curl -u guest:guest http://localhost:15672/api/queues

# Get queue messages
curl -u guest:guest http://localhost:15672/api/queues/%2F/render-jobs
```

### Monitor Logs

```bash
# Backend logs (in terminal where backend is running)
# Watch for:
# - "Publishing job to isolated render service"
# - "Render service unavailable, falling back to legacy queue"

# Render Service logs (in terminal where render-service is running)
# Watch for:
# - "Consuming message from render-jobs queue"
# - "Rendering Remotion composition"
# - "Video uploaded to storage"
# - "Job completed"
```

## Common Issues

### Issue 1: Render Service Not Receiving Jobs

**Symptoms**: Jobs stuck in "pending" status

**Checks**:
1. Verify `RENDER_SERVICE_ENABLED=true` in backend `.env`
2. Check backend is restarted after flag change
3. Verify RabbitMQ connection in render service: `curl http://localhost:4000/health/deep`
4. Check RabbitMQ management UI for messages in `render-jobs` queue

### Issue 2: FFmpeg/Remotion Errors

**Symptoms**: Jobs fail with "render failed" error

**Checks**:
1. Verify FFmpeg installed: `ffmpeg -version`
2. Check Remotion project exists: `ls apps/render-service/remotion/`
3. Check render service logs for specific error
4. Verify temporary directory permissions: `ls -la apps/render-service/tmp/`

### Issue 3: Storage Upload Failures

**Symptoms**: Render completes but job not marked as completed

**Checks**:
1. Verify MinIO running: `curl http://localhost:9000`
2. Check MinIO credentials in render service `.env`
3. Verify bucket exists: Check MinIO console at http://localhost:9001
4. Check render service logs for upload errors

### Issue 4: Database Connection Errors

**Symptoms**: Service fails to start or health check fails

**Checks**:
1. Verify PostgreSQL running: `docker ps | grep postgres`
2. Test connection: `psql $DATABASE_URL`
3. Check DATABASE_URL matches in both backend and render service `.env`

## Performance Testing

### Load Testing

```bash
# Create multiple jobs concurrently
for i in {1..5}; do
  curl -X POST http://localhost:3234/api/v1/jobs/preview \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer YOUR_TOKEN" \
    -d "{\"url\":\"https://www.immoweb.be/en/classified/test-$i\"}"
done

# Check worker pool status
curl http://localhost:4000/internal/render/health | jq '.activeWorkers'
```

### Resource Monitoring

```bash
# Render service resources
docker stats immostory-render-service

# Or for native Node.js
top -p $(pgrep -f "render-service")
```

## Success Criteria

✅ **Scenario 1 (Legacy)**: Jobs process successfully with RENDER_SERVICE_ENABLED=false
✅ **Scenario 2 (Render Service)**: Jobs process through render service with RENDER_SERVICE_ENABLED=true
✅ **Scenario 3 (Fallback)**: Jobs fall back to legacy when render service unavailable
✅ **Health Checks**: All health endpoints return 200 OK
✅ **Database**: Jobs marked as completed with video URLs
✅ **Storage**: Videos uploaded to MinIO
✅ **Logs**: Clean logs without errors

## Next Steps After Local Testing

1. **Fix any issues found during testing**
2. **Update feature flag in production**:
   ```bash
   RENDER_SERVICE_ENABLED=true
   ```
3. **Deploy render service to server** (see DEPLOYMENT.md)
4. **Monitor production logs and metrics**
5. **Gradually ramp up traffic** (optional: use percentage-based feature flag)
