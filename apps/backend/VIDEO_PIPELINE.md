# DakDak Video Production Pipeline

Complete documentation of the video generation pipeline from property listing to final video output.

## Table of Contents

1. [Overview](#overview)
2. [Pipeline Architecture](#pipeline-architecture)
3. [Step-by-Step Process](#step-by-step-process)
4. [Renderer Comparison](#renderer-comparison)
5. [Configuration](#configuration)
6. [API Reference](#api-reference)

---

## Overview

The DakDak video production pipeline transforms real estate listings into professional marketing videos with AI-generated narration, avatar presenters, and cinematic visuals.

### Video Features

- **Görsel Efektler**: Smooth Ken Burns pan/zoom animasyonları
- **Seslendirme**: AI-generated narration (ElevenLabs TTS)
- **Avatar**: Talking head presenter (Fal.ai/KlingAI/Higgsfield)
- **Müzik**: Background music with volume control
- **Subtitle**: Burned-in captions with fade effects
- **Format**: Landscape (1920x1080), Square (1080x1080), Reels (1080x1920)

---

## Pipeline Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        DAKDAK VIDEO PIPELINE                        │
└─────────────────────────────────────────────────────────────────────┘

┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│   INPUT      │    │    PROCESS    │    │    OUTPUT     │
│              │    │              │    │              │
│ • Listing URL│───▶│ Scraping     │───▶│ • MP4 Video   │
│ • Listing ID │    │ Story Gen    │    │ • Thumbnail   │
│              │    │ TTS          │    │ • Metadata    │
└──────────────┘    │ Avatar Gen   │    └──────────────┘
                   │ Video Render │
                   └──────────────┘
```

---

## Step-by-Step Process

### Step 1: Scraping 🌐

**Purpose**: Extract listing data from real estate websites

**Sources**: Immoweb, Zimmo, Immoscoop, Hillewaere, Swevers, Era.be

**Technologies**:
- Puppeteer with BrightData proxy
- ScraperAPI fallback
- Crawlee as final fallback

**Output**: `ScrapedListing`
```typescript
interface ScrapedListing {
  title: string;
  description?: string;
  price?: number;
  priceType?: 'sale' | 'rent';
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  livingArea?: number;
  city?: string;
  postalCode?: string;
  images: Array<{ url: string; alt?: string }>;
  features?: string[];
  sourceUrl: string;
  source: ListingSource;
}
```

**Cache Strategy**:
- Listings cached for 24 hours
- Jobs cached for 24 hours
- Avoids re-scraping with `listingId` reuse

---

### Step 2: Story Generation 📝

**Purpose**: Create engaging narration script from listing data

**Provider**: OpenRouter (LLM aggregation)

**Model**: Default varies (configurable via `OPENROUTER_MODEL`)

**Input**: `ScrapedListing` + language + duration

**Output**: `StoryResult`
```typescript
interface StoryResult {
  script: string;
  wordCount: number;
  language: 'nl' | 'fr' | 'en';
  duration: number;
  usage?: {
    totalTokens: number;
    model: string;
  };
}
```

**Story Styles**:
- `professional`: Formal, informative
- `casual`: Friendly, conversational
- `luxury`: Elegant, sophisticated
- `energetic`: Dynamic, exciting

---

### Step 3: Text-to-Speech 🗣️

**Purpose**: Convert script to natural voice narration

**Providers**:
1. **ElevenLabs** (Primary)
   - High-quality neural voices
   - Language: NL, FR, EN
   - Configurable voice ID
2. **Google Cloud TTS** (Fallback)
   - Standard TTS quality
   - Lower cost

**Output**: `TTSResult`
```typescript
interface TTSResult {
  audioPath: string;      // Path to generated audio file
  duration: number;       // Audio duration in seconds
  durationMs: number;     // Duration in milliseconds
  charCount: number;      // Character count
  provider: 'elevenlabs' | 'google-cloud-tts';
}
```

**Configuration**:
```typescript
interface TTSOptions {
  language: 'nl' | 'fr' | 'en';
  stability: 0.5;          // 0-1, lower = more expressive
  similarityBoost: 0.75;   // 0-1, higher = more similar to voice
  voiceId?: string;        // Specific voice ID
}
```

---

### Step 4: Avatar Generation 🎭

**Purpose**: Create talking head presenter video

**Providers** (tried in order):
1. **Fal.ai** (Primary)
   - Lip-synced avatar from image
   - Requires custom avatar image
   - Best quality
2. **KlingAI** (Fallback)
   - Image-to-video avatar
   - Good quality
3. **Higgsfield** (Fallback)
   - Text-to-avatar video
   - No image required

**Output**: Avatar video file path

**Configuration**:
```typescript
interface AvatarConfig {
  enabled: boolean;
  avatarId?: string;           // Predefined avatar ID
  customAvatarImage?: string;  // Custom image URL
  position: 'left' | 'right';   // Overlay position
  scale: number;                // 0.5 - 1.0
}
```

**Avatar Specifications**:
- Resolution: Varies by provider
- Duration: 5-10 seconds (looped)
- Format: MP4 (H.264)
- Position: Bottom-left or bottom-right
- Size: 30-50% of screen width

---

### Step 5: Subtitle Generation 📄

**Purpose**: Generate timed subtitles from script

**Method**: Word-based timing with WPM calculation

**Configuration**:
```typescript
interface SubtitleOptions {
  maxCharsPerLine?: number;      // Default 40
  maxLinesPerSubtitle?: number;   // Default 2
  wordsPerMinute?: number;        // Default 150
  minDisplayTime?: number;        // Minimum seconds per subtitle
}
```

**Output**: `SubtitleResult`
```typescript
interface SubtitleResult {
  srtPath: string;              // Path to SRT file
  entries: SubtitleEntry[];
}

interface SubtitleEntry {
  index: number;
  startTime: number;            // Seconds
  endTime: number;              // Seconds
  text: string;
}
```

---

### Step 6: Music Selection 🎵

**Purpose**: Add background music for emotional impact

**Source**: Internal music library (configurable)

**Output**: Music file path or null

**Configuration**:
```typescript
musicId?: string;      // Specific track ID
musicVolume?: number;  // 0-1, default 0.3
```

---

### Step 7: Video Rendering 🎬

**Purpose**: Combine all elements into final video

**Two Render Engines**:

#### A. FFmpeg Renderer (Traditional)
- Fast, proven, widely compatible
- Direct FFmpeg filter chain
- All features supported

**Features**:
- ✅ Ken Burns pan/zoom (smooth cubic-bezier easing)
- ✅ Audio muxing (narration + music)
- ✅ Subtitle burning
- ✅ Avatar overlay
- ✅ Image transitions
- ✅ Text overlays (intro card)

**Ken Burns Implementation**:
```typescript
// Smooth cubic-bezier easing (3t² - 2t³)
const t = `on/${frames}`;
const easingExpr = `(${t}*${t}*(3-2*${t}))`;

// Zoom expression
const zoomExpr = `${startZoom}+${zoomDelta}*${easingExpr}`;

// Pan expression
const panExpr = `${centerExpr}+${panAmount}*${dimSize}*${easingExpr}`;

// FFmpeg zoompan filter
`zoompan=z='${zoomExpr}':x='${panXExpr}':y='${panYExpr}':d=${frames}`
```

#### B. Remotion Renderer (React-based)
- Modern, declarative, component-based
- Superior animation quality
- All features supported

**Features**:
- ✅ Smooth pan/zoom animations
- ✅ Native Audio component (music)
- ✅ Native SubtitleOverlay component
- ✅ Native Video component (avatar)
- ✅ Sequence-based timing
- ✅ Glassmorphism UI elements

**Component Structure**:
```typescript
<ListingVideo>
  {/* Background Music */}
  <Audio src={music} volume={0.3} />

  {/* Avatar Overlay */}
  <AvatarOverlay videoPath={avatar} position="right" scale={0.8} />

  {/* Subtitles */}
  <SubtitleOverlay subtitles={subtitles} />

  {/* Image Sequences */}
  {images.map((img, i) => (
    <Sequence from={i * perImage} durationInFrames={perImage}>
      <ImageWithMotion src={img} index={i} />
      <TextOverlay text={title} />
    </Sequence>
  ))}
</ListingVideo>
```

---

## Renderer Comparison

| Feature | FFmpeg | Remotion | Winner |
|---------|--------|---------|--------|
| **Animation Quality** | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | Remotion |
| **Rendering Speed** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | FFmpeg |
| **Development Speed** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | Remotion |
| **Maintainability** | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ | Remotion |
| **Feature Parity** | 100% | 100% | Tie |
| **Format Support** | MP4, WebM | MP4 | Tie |
| **Browser Preview** | ❌ | ✅ | Remotion |

**Recommendation**:
- Use **Remotion** for: New features, complex animations, rapid iteration
- Use **FFmpeg** for: Production speed, legacy compatibility, maximum stability

---

## Configuration

### Environment Variables

```bash
# Video Generation
JOB_RATE_LIMIT_PER_DAY=10        # Max jobs per user per day
JOB_CACHE_HOURS=24                # Cache duration for listings
JOB_MIN_DURATION=30               # Minimum video duration (seconds)
JOB_MAX_DURATION=60               # Maximum video duration (seconds)
JOB_DEFAULT_DURATION=45           # Default video duration (seconds)
JOB_MAX_IMAGES=20                 # Maximum images per video

# AI Services
OPENROUTER_API_KEY=xxx            # Story generation
ELEVENLABS_API_KEY=xxx            # TTS (primary)
GOOGLE_CLOUD_CREDENTIALS=xxx      # TTS (fallback)

# Avatar Services
FAL_API_KEY=xxx                   # Fal.ai (primary)
KLINGAI_API_KEY=xxx               # KlingAI (fallback)
HIGGSFIELD_API_KEY=xxx            # Higgsfield (fallback)
AVATAR_TIMEOUT_MS=90000           # Avatar generation timeout

# Rendering
DISABLE_VIDEO_RENDERING=false    # Skip video generation (testing)
```

### Video Styles

```typescript
type VideoStyle = 'reels' | 'landscape' | 'square';

interface StyleSpec {
  reels: { width: 1080; height: 1920; fps: 30 };
  landscape: { width: 1920; height: 1080; fps: 30 };
  square: { width: 1080; height: 1080; fps: 30 };
}
```

### Motion Profiles

```typescript
type MotionProfile = 'classic' | 'modern';

// Classic: Gentle, subtle motion
// Modern: Stronger, more dynamic motion
```

---

## API Reference

### Create Video from Listing URL

```typescript
POST /api/v1/jobs/preview
{
  "url": "https://www.immoweb.be/en/classified/house/for-sale/..."
}

Response: {
  "jobId": "uuid",
  "listing": { /* ScrapedListing */ },
  "estimatedDuration": 45
}
```

### Approve and Generate Video

```typescript
POST /api/v1/jobs/{jobId}/approve
{
  "language": "nl",
  "style": "landscape",
  "duration": 45,
  "voiceId": "nl-NL-001",
  "musicId": "upbeat-piano",
  "musicVolume": 0.3,
  "renderEngine": "ffmpeg",  // or "remotion"
  "avatar": {
    "enabled": true,
    "avatarId": "presenter-1",
    "position": "right",
    "scale": 0.8
  }
}

Response: {
  "id": "uuid",
  "status": "generating",
  "videoUrl": null,
  "progress": 0,
  "stage": "story"
}
```

### Create Video from Existing Listing

```typescript
POST /api/v1/jobs/from-listing
{
  "listingId": "uuid",
  "attested": true,
  "language": "nl",
  "style": "landscape",
  "duration": 45,
  "renderEngine": "remotion"
}

Response: {
  "id": "uuid",
  "status": "awaiting_approval"
}
```

### Check Job Status

```typescript
GET /api/v1/jobs/{jobId}

Response: {
  "id": "uuid",
  "status": "completed",
  "videoUrl": "https://...",
  "signedUrlExpiresAt": "2026-01-29T16:00:00Z",
  "progress": 100,
  "stage": "complete",
  "metrics": {
    "scrapeDurationMs": 2500,
    "generationDurationMs": 45000,
    "totalDurationMs": 47500
  }
}
```

---

## Progress Stages

```typescript
type JobStage =
  | 'awaiting_approval'  // Ready to start
  | 'scraping'           // Extracting listing data
  | 'story'              // Generating narration script
  | 'tts'                // Creating voice audio
  | 'avatar'             // Creating avatar video
  | 'subtitles'          // Generating subtitles
  | 'render'             // Rendering final video
  | 'complete'           // Video ready
  | 'failed';            // Error occurred
```

**Progress Timeline**:
- Scraping: 0-10%
- Story: 10-25%
- TTS: 25-50%
- Avatar: 50-65% (if enabled)
- Subtitles: 55-65%
- Render: 65-95%
- Complete: 100%

---

## File Organization

```
src/modules/video-generator/
├── video-generator.service.ts    # Main orchestrator
├── ffmpeg.service.ts              # FFmpeg renderer
├── remotion.service.ts            # Remotion renderer
├── storyteller.service.ts         # Story generation
├── tts.service.ts                 # Text-to-speech
├── music.service.ts               # Music selection
├── subtitle.service.ts            # Subtitle generation
├── higgsfield/                    # Higgsfield integration
├── klingai/                       # KlingAI integration
├── falai/                         # Fal.ai integration
└── video-generator.module.ts      # DI configuration

remotion/
├── index.tsx                      # Entry point
├── Root.tsx                       # Composition definitions
├── ListingVideo.tsx               # Main component
└── tsconfig.json                  # Remotion TS config
```

---

## Cost Tracking

All API usage is tracked with cost estimation:

```typescript
interface CostBreakdown {
  openrouter_story: number;        // LLM tokens
  elevenlabs_tts: number;          // TTS characters
  google_tts: number;              // TTS fallback
  fal_avatar: number;              // Fal.ai avatar
  higgsfield_avatar: number;       // Higgsfield avatar
  klingai_avatar: number;          // KlingAI avatar
}

interface VideoCost {
  currency: 'USD';
  totalUsd: number;
  breakdown: CostBreakdown;
}
```

**Cost Rates** (configurable):
- OpenRouter: ~$0.001 per 1K tokens
- ElevenLabs: ~$0.30 per 1K characters
- Fal.ai: ~$0.10 per minute
- Higgsfield: ~$0.05 per minute
- KlingAI: ~$0.08 per minute

---

## Troubleshooting

### Video Appears Jittery/Choppy

**Cause**: Linear easing or too-fast zoom changes

**Solution**:
- FFmpeg: Now uses cubic-bezier easing (`3t² - 2t³`)
- Remotion: Already uses smooth easing
- Reduce zoom range (startZoom → endZoom)
- Increase duration per image

### Avatar Not Appearing

**Causes**:
1. Avatar generation failed (check logs)
2. Avatar disabled in config
3. Scale too small/large
4. Position off-screen

**Solutions**:
1. Check avatar generation timeout
2. Verify `avatarConfig.enabled = true`
3. Adjust scale (0.5 - 1.0)
4. Verify position is 'left' or 'right'

### Audio Out of Sync

**Causes**:
1. TTS duration mismatch
2. Frame rate issues
3. Muxing problems

**Solutions**:
1. Verify TTS returned correct duration
2. Use consistent FPS (30)
3. Check `ffmpeg.muxAudioAndSubtitles` timing

---

## Performance Tips

1. **Use Remotion for development**: Faster iteration, visual preview
2. **Use FFmpeg for production**: Faster rendering, proven stability
3. **Cache aggressively**: Reuse listings, avoid re-scraping
4. **Limit image count**: More images = longer render time
5. **Parallel processing**: Avatar + subtitles can run in parallel

---

## Future Enhancements

- [ ] Real-time preview in browser
- [ ] Custom avatar upload workflow
- [ ] Voice cloning support
- [ ] Multi-language subtitles
- [ ] Interactive hotspots in video
- [ ] A/B testing for scripts
- [ ] Video templates library

---

**Last Updated**: 2026-01-28
**Version**: 2.0.0
**Status**: Production Ready ✅
