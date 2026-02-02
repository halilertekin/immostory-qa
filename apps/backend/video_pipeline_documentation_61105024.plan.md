---
name: Video Pipeline Documentation
overview: DakDak video oluşturma pipeline'ının detaylı dokümantasyonu ve TTS/Avatar süre sorunlarının kök neden analizi.
todos:
  - id: create-doc
    content: Create comprehensive pipeline documentation at docs/VIDEO_PIPELINE.md
    status: pending
  - id: add-logging
    content: Add duration logging to video-generator.service.ts for debugging
    status: pending
  - id: fix-klingai
    content: Fix KlingAI hardcoded duration in avatar-orchestrator.service.ts
    status: pending
  - id: fix-google-tts
    content: Fix Google TTS API 200 character limit truncation
    status: pending
  - id: test-flow
    content: Test full pipeline with logging to identify exact failure point
    status: pending
isProject: false
---

# DakDak Video Generation Pipeline - Documentation and Issue Analysis

## 1. High-Level Architecture

```mermaid
flowchart TD
    subgraph UserFlow[User Flow]
        A[User submits URL] --> B[previewJob]
        B --> C[Scraper Service]
        C --> D[User approves]
        D --> E[approveJob]
    end
    
    subgraph Pipeline[Video Generation Pipeline]
        E --> F[RabbitMQ Queue]
        F --> G[JobsConsumer]
        G --> H[VideoGeneratorService]
    end
    
    subgraph VideoGen[Video Generation Steps]
        H --> I[1. Story Generation - OpenRouter]
        I --> J[2. TTS Generation - ElevenLabs/Vertex]
        J --> K[3. Avatar Generation - Optional]
        K --> L[4. Subtitle Generation]
        L --> M[5. Video Rendering - FFmpeg/Remotion]
        M --> N[6. Upload to MinIO]
    end
    
    subgraph Providers[External Providers]
        I --> O[OpenRouter LLM]
        J --> P[ElevenLabs / Google Cloud TTS]
        K --> Q[HeyGen / Higgsfield / Fal.ai / KlingAI]
    end
```



## 2. Key Services and Files


| Service             | File Path                                                                 | Purpose                             |
| ------------------- | ------------------------------------------------------------------------- | ----------------------------------- |
| Jobs Service        | `apps/backend/src/modules/jobs/jobs.service.ts`                           | Main orchestrator                   |
| Video Generator     | `apps/backend/src/modules/video-generator/video-generator.service.ts`     | Pipeline coordinator                |
| Storyteller         | `apps/backend/src/modules/ai/storyteller.service.ts`                      | LLM story generation                |
| TTS Service         | `apps/backend/src/modules/ai/tts.service.ts`                              | Voice synthesis                     |
| Avatar Orchestrator | `apps/backend/src/modules/video-generator/avatar-orchestrator.service.ts` | Multi-provider avatar               |
| FFmpeg Service      | `apps/backend/src/modules/video-generator/ffmpeg.service.ts`              | Video rendering                     |
| Remotion Service    | `apps/backend/src/modules/video-generator/remotion.service.ts`            | React-based rendering               |
| Render Service      | `apps/render-service/`                                                    | Isolated render service (port 4000) |


## 3. Duration Flow Analysis - THE CRITICAL ISSUE

```mermaid
sequenceDiagram
    participant User
    participant VideoGen as VideoGenerator
    participant Story as Storyteller
    participant TTS as TTSService
    participant Avatar as AvatarProvider
    participant Render as FFmpeg/Remotion
    
    User->>VideoGen: duration=45s
    VideoGen->>Story: generateStory(duration=45s)
    Note over Story: targetWordCount = (45/60) * 140 = 105 words
    Story-->>VideoGen: script (wordCount, estimatedDuration)
    
    VideoGen->>TTS: generateSpeech(script)
    Note over TTS: ElevenLabs/Vertex generates audio
    Note over TTS: ffprobe measures actual duration
    TTS-->>VideoGen: audioPath, duration (ACTUAL)
    
    Note over VideoGen: desiredDuration = max(45s, tts.duration)
    Note over VideoGen: finalDuration calculated from images
    
    VideoGen->>Avatar: generate(script, finalDuration)
    Note over Avatar: KlingAI: duration=5 (HARDCODED!)
    Avatar-->>VideoGen: avatarVideo (may be short!)
    
    VideoGen->>Render: renderVideo(finalDuration)
    Render-->>VideoGen: finalVideo
```



## 4. Identified Issues and Root Causes

### Issue 1: TTS Duration is 5-6 seconds instead of 45s

**Possible Root Causes:**

1. **Story Too Short (Most Likely)**
  - Location: `[storyteller.service.ts` line 99-103](apps/backend/src/modules/ai/storyteller.service.ts)
  - If all LLM models fail, `buildFallbackScript()` is called
  - Fallback script is approximately 50-60 words = ~20-24 seconds
  - If even that fails or script is empty, silent audio of 3-5 seconds is generated
2. **TTS Provider Failure Chain**
  - Location: `[tts.service.ts` line 149-257](apps/backend/src/modules/ai/tts.service.ts)
  - Fallback order: Google Cloud TTS -> ElevenLabs -> Google TTS API -> Silent Audio
  - If all fail, silent audio of 5 seconds is generated (line 243-256)
3. **Google TTS API Truncation**
  - Location: `[tts.service.ts` line 605](apps/backend/src/modules/ai/tts.service.ts)
  - `text.slice(0, 200)` truncates to 200 characters
  - This would produce only a few seconds of audio

### Issue 2: Avatar Duration is Short (5-6 seconds)

**Root Causes:**

1. **KlingAI Hardcoded Duration**
  - Location: `[avatar-orchestrator.service.ts` line 261](apps/backend/src/modules/video-generator/avatar-orchestrator.service.ts)
  - `duration: 5` is hardcoded for KlingAI
2. **Video Generator KlingAI Duration Calculation**
  - Location: `[video-generator.service.ts` line 346](apps/backend/src/modules/video-generator/video-generator.service.ts)
  - `klingDuration = Math.min(10, Math.max(5, Math.round(finalDuration / 9)))`
  - For 45s video: 45/9 = 5s (capped to 5-10 range)
3. **Fal.ai Duration Estimation**
  - Location: `[avatar-orchestrator.service.ts` line 237-240](apps/backend/src/modules/video-generator/avatar-orchestrator.service.ts)
  - Uses `estimateDuration(script)` which depends on script length

### Issue 3: Background Music Configuration

- Location: `[music.service.ts](apps/backend/src/modules/ai/music.service.ts)`
- Music is selected by `musicId` from catalog
- Volume default: 0.3
- Music URL passed to FFmpeg or Remotion for mixing

## 5. Environment Configuration


| Variable                      | Default | Purpose                                   |
| ----------------------------- | ------- | ----------------------------------------- |
| `JOB_MIN_DURATION`            | 30      | Minimum video duration (seconds)          |
| `JOB_MAX_DURATION`            | 60/180  | Maximum video duration (seconds)          |
| `JOB_DEFAULT_DURATION`        | 45      | Default video duration (seconds)          |
| `OPENROUTER_API_KEY`          | -       | Story generation LLM                      |
| `ELEVENLABS_API_KEY`          | -       | Primary TTS provider                      |
| `GOOGLE_TTS_CREDENTIALS_JSON` | -       | Google Cloud TTS (Vertex)                 |
| `TTS_PROVIDER`                | -       | Set to 'google'/'vertex' to prefer Vertex |
| `AVATAR_TIMEOUT_MS`           | 90000   | Avatar generation timeout                 |
| `RENDER_SERVICE_ENABLED`      | false   | Use isolated render service               |


## 6. Render Service (Port 4000)

- Location: `apps/render-service/`
- Docker: `apps/render-service/docker-compose.render-service.yml`
- Isolated NestJS service for video rendering
- Consumes from `render-jobs` queue
- Configuration:
  - `REMOTION_CONCURRENCY=2`
  - `RENDER_MAX_WORKERS=4`
  - `REMOTION_MAX_MEMORY=4096`

## 7. Investigation Checklist

### Step 1: Check Story Generation

- Verify `OPENROUTER_API_KEY` is set and valid
- Check backend logs for "Generated script with..." or "Using fallback script"
- Log word count from story generation

### Step 2: Check TTS Generation

- Verify TTS provider credentials (ElevenLabs/Google)
- Check logs for "ElevenLabs TTS generated" or "Google Cloud TTS generated"
- Check if silent audio is being generated

### Step 3: Check Avatar Duration

- Verify avatar provider credentials
- Check KlingAI duration parameter
- Review Fal.ai duration estimation

### Step 4: Check Video Duration Flow

- Log `requestedDuration`, `desiredDuration`, `finalDuration`
- Verify `ttsResult.duration` value
- Check if FFmpeg/Remotion receives correct duration

## 8. Recommended Fixes

### Fix 1: Story Length Validation

Add minimum word count check in `storyteller.service.ts`:

```typescript
// After line 154, add retry with longer prompt if too short
if (wordCount < targetWordCount * 0.5) {
  this.logger.warn(`Script too short, retrying with emphasis...`);
  // Retry with explicit word count requirement
}
```

### Fix 2: KlingAI Duration Parameter

Update `[avatar-orchestrator.service.ts` line 261](apps/backend/src/modules/video-generator/avatar-orchestrator.service.ts):

```typescript
// Pass actual duration instead of hardcoded 5
duration: Math.min(60, options.avatarConfig.duration || 45),
```

### Fix 3: Google TTS API Text Limit

Fix `[tts.service.ts` line 605](apps/backend/src/modules/ai/tts.service.ts):

- Use `getAllAudioBase64` for long text support
- Or split text into chunks and concatenate

### Fix 4: Add Duration Logging

Add comprehensive logging in `video-generator.service.ts`:

```typescript
this.logger.log(`Duration flow: requested=${requestedDuration}, tts=${ttsResult.duration}, desired=${desiredDuration}, final=${finalDuration}`);
```

## 9. Quick Diagnosis Commands

```bash
# Check backend logs for story/TTS issues
pnpm --filter @dakdak/backend dev 2>&1 | grep -E "(Generated script|TTS|duration|fallback)"

# Check if render service is running
curl http://localhost:4000/health

# Check RabbitMQ queues
docker exec -it rabbitmq rabbitmqctl list_queues
```

