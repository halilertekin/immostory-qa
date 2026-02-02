---
name: Video Avatar Pipeline
overview: Backend'de pre-render aşaması ekleyerek avatar video üretimini render-service'ten önce tamamlama, HeyGen entegrasyonu ve render-service performans optimizasyonlarını içeren tam akış planı.
todos:
  - id: pre-render-service
    content: Backend'de PreRenderService oluştur - Avatar video üretimi orchestration
    status: pending
  - id: heygen-provider
    content: Video generator'a HeyGen provider ekle (case 'heygen')
    status: pending
  - id: heygen-storage
    content: HeyGen service'e MinIO upload ekle (7 gün expire sorunu)
    status: pending
  - id: queue-payload
    content: Queue message interface'e videoUrl field ekle
    status: pending
  - id: avatar-resolution
    content: Render-service resolveAvatarConfig() - videoUrl önceliği
    status: pending
  - id: startup-bundle
    content: Remotion service onModuleInit() - startup bundling
    status: pending
  - id: health-nonblocking
    content: Health controller - non-blocking metrics cache
    status: pending
  - id: worker-isolation
    content: Worker pool - child_process isolation (opsiyonel)
    status: pending
  - id: test-local-avatar
    content: Local avatar mp4 ile 10s test render
    status: pending
  - id: test-heygen-flow
    content: HeyGen -> Storage -> Render-service tam akış testi
    status: pending
isProject: false
---

# Video Avatar Pipeline - Tam Akış Planı

## Mevcut Sorunlar

1. **Avatar görünmüyor**: `avatarConfig` gönderiliyor ama video URL üretilmiyor
2. **Render-service bloklanıyor**: Tek thread, bundling geç, health timeout
3. **HeyGen kullanılmıyor**: Service var ama video-generator'da çağrılmıyor

---

## Faz 1: Pre-render Aşaması (Backend)

Avatar video üretimini render-service'e göndermeden önce tamamla.

### 1.1 Avatar Orchestrator Güncellemesi

**Dosya:** `[apps/backend/src/modules/video-generator/avatar-orchestrator.service.ts](apps/backend/src/modules/video-generator/avatar-orchestrator.service.ts)`

- HeyGen provider desteği ekle
- Provider öncelik sıralaması: `heygen` > `replicate` > `fal` > `higgsfield` > `kling`
- Her provider için timeout ve fallback mantığı

### 1.2 Jobs Service Pre-render Aşaması

**Dosya:** `[apps/backend/src/modules/jobs/jobs.service.ts](apps/backend/src/modules/jobs/jobs.service.ts)`

`approveJob()` metodunda render-service'e göndermeden önce:

```typescript
// Yeni akış (approveJob içinde)
if (avatarConfig?.enabled && avatarConfig?.provider) {
  const avatarVideoUrl = await this.generateAvatarVideo({
    provider: avatarConfig.provider,
    avatarId: avatarConfig.avatarId,
    voiceId: avatarConfig.voiceId,
    script: generatedStory.script,
    audioUrl: ttsResult.audioUrl,
  });
  avatarConfig.videoUrl = avatarVideoUrl; // URL'i config'e ekle
}
```

### 1.3 Queue Payload Güncellemesi

**Dosya:** `[apps/render-service/src/queue/render.consumer.ts](apps/render-service/src/queue/render.consumer.ts)`

```typescript
interface QueueMessage {
  avatarConfig?: {
    enabled: boolean;
    videoUrl?: string;  // YENİ: Pre-generated video URL
    position: 'left' | 'right';
    scale: number;
  };
}
```

---

## Faz 2: HeyGen Entegrasyonu

### 2.1 Video Generator'a HeyGen Provider Ekleme

**Dosya:** `[apps/backend/src/modules/video-generator/video-generator.service.ts](apps/backend/src/modules/video-generator/video-generator.service.ts)`

Mevcut avatar generation flow'una HeyGen ekle (satır ~462-627):

```typescript
// Provider switch case'ine ekle
case 'heygen':
  reportProgress('avatar', 65, 'Generating avatar video (HeyGen)...');
  const heygenResult = await this.heygenService.generateAvatarVideo({
    script,
    avatarId: avatarConfig.avatarId,
    voiceId: avatarConfig.voiceId || 'default',
    language: options.language,
    aspectRatio: this.getAspectRatio(options.style),
  });
  avatarVideoPath = heygenResult.videoPath;
  break;
```

### 2.2 HeyGen Service Güncellemesi

**Dosya:** `[apps/backend/src/modules/heygen/heygen.service.ts](apps/backend/src/modules/heygen/heygen.service.ts)`

- Storage entegrasyonu: Video'yu MinIO'ya yükle (7 gün sonra HeyGen URL'i expire oluyor)
- Retry logic ekle
- Timeout handling iyileştir

---

## Faz 3: Render-service Optimizasyonu

### 3.1 Startup Bundling

**Dosya:** `[apps/render-service/src/video-generator/remotion.service.ts](apps/render-service/src/video-generator/remotion.service.ts)`

```typescript
// onModuleInit() metoduna ekle
async onModuleInit() {
  this.logger.log('Pre-bundling Remotion project on startup...');
  await this.ensureBundle();
  this.logger.log('Remotion bundle ready');
}
```

### 3.2 Health Check Ayrı Thread

**Dosya:** `[apps/render-service/src/health/health.controller.ts](apps/render-service/src/health/health.controller.ts)`

- Health check'i non-blocking yap
- Son render durumunu cache'le
- Render sırasında bile yanıt verebilsin

### 3.3 Worker Thread/Process Isolation (Opsiyonel)

**Dosya:** `[apps/render-service/src/render/worker-pool.service.ts](apps/render-service/src/render/worker-pool.service.ts)`

- `worker_threads` veya `child_process.fork()` kullan
- Her render isolated process'te çalışsın
- Memory leak önleme

---

## Faz 4: Avatar Config Flow Düzeltmesi

### 4.1 Render-service Avatar Resolution

**Dosya:** `[apps/render-service/src/video-generator/video-generator.service.ts](apps/render-service/src/video-generator/video-generator.service.ts)`

```typescript
private resolveAvatarConfig(config) {
  if (!config?.enabled) return undefined;

  // Öncelik: videoUrl > avatarId (URL formatında) > undefined
  const videoPath = config.videoUrl || config.avatarId || config.customAvatarImage;
  
  if (!videoPath) {
    this.logger.warn('Avatar enabled but no videoUrl provided');
    return undefined;
  }
  
  return { videoPath, position: config.position, scale: config.scale };
}
```

---

## Akış Diyagramı

```mermaid
sequenceDiagram
    participant Web
    participant Backend
    participant HeyGen
    participant Replicate
    participant MinIO
    participant RabbitMQ
    participant RenderService

    Web->>Backend: approveJob(avatarConfig)
    Backend->>Backend: validateJob()
    
    alt Avatar Enabled
        alt Provider = heygen
            Backend->>HeyGen: generateAvatarVideo(script, avatarId)
            HeyGen-->>Backend: videoUrl (expires 7 days)
            Backend->>MinIO: upload(video)
            MinIO-->>Backend: signedUrl
        else Provider = replicate
            Backend->>Replicate: run(fabric-1.0, image, audio)
            Replicate-->>Backend: videoUrl (expires 1 hour)
            Backend->>MinIO: upload(video)
            MinIO-->>Backend: signedUrl
        end
        Backend->>Backend: avatarConfig.videoUrl = signedUrl
    end
    
    Backend->>RabbitMQ: publishRenderJob(payload with videoUrl)
    RabbitMQ->>RenderService: consume(job)
    RenderService->>RenderService: resolveAvatarConfig() -> videoPath
    RenderService->>RenderService: Remotion render with avatar overlay
    RenderService->>MinIO: upload(finalVideo)
    RenderService->>Backend: notifyComplete(jobId, videoUrl)
```



---

## Dosya Değişiklikleri Özeti


| Dosya                                                                 | Değişiklik                   |
| --------------------------------------------------------------------- | ---------------------------- |
| `apps/backend/src/modules/jobs/jobs.service.ts`                       | Pre-render avatar generation |
| `apps/backend/src/modules/video-generator/video-generator.service.ts` | HeyGen provider case         |
| `apps/backend/src/modules/heygen/heygen.service.ts`                   | Storage upload, retry logic  |
| `apps/render-service/src/queue/render.consumer.ts`                    | videoUrl field interface     |
| `apps/render-service/src/video-generator/video-generator.service.ts`  | videoUrl önceliği            |
| `apps/render-service/src/video-generator/remotion.service.ts`         | onModuleInit bundling        |
| `apps/render-service/src/health/health.controller.ts`                 | Non-blocking health          |


---

## Test Stratejisi

1. **Unit test**: HeyGen service, Replicate service
2. **Integration test**: Pre-render flow (mock AI services)
3. **E2E test**: Tam akış (HeyGen sandbox veya test avatar)
4. **Performance test**: Render-service health check latency

---

## Environment Variables

```bash
# HeyGen
HEYGEN_ENABLED=true
HEYGEN_API_KEY=your_key
HEYGEN_DEFAULT_AVATAR_ID=Abigail_expressive_2024112501

# Replicate
REPLICATE_AVATAR_ENABLED=true
REPLICATE_API_TOKEN=your_token
REPLICATE_FABRIC_MODEL=veed/fabric-1.0

# Render-service
REMOTION_PREBUNDLE_ON_STARTUP=true
RENDER_WORKER_ISOLATION=true
```

