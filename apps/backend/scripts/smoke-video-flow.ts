import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:3234/api/v1';
const SMOKE_URL =
  process.env.SMOKE_URL ?? 'https://www.immoscoop.be/te-koop/2400-mol/1044423';

const DEFAULT_PASSWORD = 'SmokeTest!12345678';
const SMOKE_MUSIC_ID = process.env.SMOKE_MUSIC_ID;
const SMOKE_AVATAR_ID = process.env.SMOKE_AVATAR_ID;
const SMOKE_AVATAR_ENABLED = process.env.SMOKE_AVATAR_ENABLED === 'true';
const SMOKE_AVATAR_POSITION = (process.env.SMOKE_AVATAR_POSITION as 'left' | 'right') || 'right';
const SMOKE_AVATAR_SCALE = process.env.SMOKE_AVATAR_SCALE ? Number(process.env.SMOKE_AVATAR_SCALE) : undefined;

type RegisterResponse = { accessToken: string; refreshToken: string };
type PreviewResponse = { jobId: string; listing: any; estimatedDuration: number };

function nowMs() {
  return Date.now();
}

function formatMs(ms: number | null | undefined) {
  if (typeof ms !== 'number') return 'n/a';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

async function api<T>(
  endpoint: string,
  opts: {
    method: 'GET' | 'POST';
    token?: string;
    body?: any;
  },
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: opts.method,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  const text = await res.text();
  const json = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const message =
      (json && (json.message || json.error)) || res.statusText || 'Request failed';
    throw new Error(`${opts.method} ${endpoint} failed (${res.status}): ${message}`);
  }

  return json as T;
}

async function main() {
  console.log(`API_BASE_URL: ${API_BASE_URL}`);
  console.log(`SMOKE_URL: ${SMOKE_URL}`);

  const email = `smoke+${Date.now()}@example.com`;
  const name = 'DakDak Smoke Test';

  const start = nowMs();

  console.log('\n[1/4] Registering a fresh user (terms/privacy acceptance required)...');
  const registerRes = await api<RegisterResponse>('/auth/register', {
    method: 'POST',
    body: {
      email,
      password: DEFAULT_PASSWORD,
      name,
      termsAccepted: true,
      privacyAccepted: true,
    },
  });
  const token = registerRes.accessToken;

  console.log('\n[2/4] Preview scraping...');
  const previewStart = nowMs();
  const preview = await api<PreviewResponse>('/jobs/preview', {
    method: 'POST',
    token,
    body: { url: SMOKE_URL },
  });
  const previewMs = nowMs() - previewStart;
  console.log(`Preview OK: jobId=${preview.jobId}`);
  console.log(`Estimated generation time (backend): ~${preview.estimatedDuration}s`);
  console.log(`Images scraped: ${Array.isArray(preview.listing?.images) ? preview.listing.images.length : 0}`);
  console.log(`Preview wall time: ${formatMs(previewMs)}`);

  console.log('\n[3/4] Approving and starting generation...');
  await api(`/jobs/${preview.jobId}/approve`, {
    method: 'POST',
    token,
    body: {
      language: 'nl',
      duration: 45,
      ...(SMOKE_MUSIC_ID ? { musicId: SMOKE_MUSIC_ID } : {}),
      ...(SMOKE_AVATAR_ENABLED
        ? {
          avatar: {
            enabled: true,
            avatarId: SMOKE_AVATAR_ID,
            position: SMOKE_AVATAR_POSITION,
            ...(typeof SMOKE_AVATAR_SCALE === 'number' ? { scale: SMOKE_AVATAR_SCALE } : {}),
          },
        }
        : {}),
    },
  });

  console.log('\n[4/4] Polling job until completion...');
  const pollIntervalMs = 4000;
  const maxWaitMs = 20 * 60 * 1000;
  const pollStart = nowMs();

  while (true) {
    const job: any = await api(`/jobs/${preview.jobId}`, { method: 'GET', token });
    const status = job.status as string;
    const progress = job.metadata?.progress;
    const message = job.metadata?.message;

    console.log(
      `- status=${status}${typeof progress === 'number' ? ` progress=${progress}%` : ''}${message ? ` message="${message}"` : ''
      }`,
    );

    if (status === 'failed') {
      const timings = job.metadata?.timings || {};
      const metrics = job.metrics || {};
      console.log('\nJob failed. Partial timings:');
      console.log(`- scrapeDuration: ${formatMs(metrics.scrapeDurationMs)}`);
      console.log(`- generationDuration: ${formatMs(metrics.generationDurationMs)}`);
      console.log(`- totalDuration: ${formatMs(metrics.totalDurationMs)}`);
      console.log(`- storyStartedAtMs: ${typeof timings.storyStartedAtMs === 'number' ? timings.storyStartedAtMs : 'n/a'}`);
      console.log(`- ttsStartedAtMs: ${typeof timings.ttsStartedAtMs === 'number' ? timings.ttsStartedAtMs : 'n/a'}`);
      throw new Error(job.errorMessage || 'Job failed');
    }
    if (status === 'completed') {
      const timings = job.metadata?.timings || {};
      const metrics = job.metrics || {};

      console.log('\nCompleted. Verifying playable download URL...');
      const videoUrl = job.videoUrl || job.signedUrl;
      if (!videoUrl || typeof videoUrl !== 'string') {
        throw new Error('Missing videoUrl/signedUrl in job response');
      }
      if (videoUrl.includes('minio.') || videoUrl.includes('/immostory/')) {
        throw new Error('MinIO URL leakage detected in job response');
      }

      // Fetch first bytes only (Range) to avoid full download
      const rangeRes = await fetch(videoUrl, {
        headers: {
          Range: 'bytes=0-1',
        },
      });
      if (![200, 206].includes(rangeRes.status)) {
        throw new Error(`Video URL fetch failed: HTTP ${rangeRes.status}`);
      }
      const acceptRanges = rangeRes.headers.get('accept-ranges');
      const contentType = rangeRes.headers.get('content-type');
      console.log(`Video URL OK: HTTP ${rangeRes.status} content-type=${contentType} accept-ranges=${acceptRanges}`);

      // Check for audio stream using ffprobe
      console.log('\nChecking for audio stream...');
      try {
        const { execSync } = require('child_process');
        // Retrieve strict info
        const cmd = `ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,channels,sample_rate -of json "${videoUrl}"`;
        const output = execSync(cmd).toString();
        const probeParams = JSON.parse(output);
        if (probeParams.streams && probeParams.streams.length > 0) {
          console.log('✅ Audio stream found:', probeParams.streams[0]);
        } else {
          console.error('❌ NO AUDIO STREAM FOUND in video!');
        }
      } catch (e) {
        console.warn('Could not run ffprobe check (might be missing or network issue):', e.message);
      }


      const totalMs = nowMs() - start;

      console.log('\nTimings (from metadata + controller metrics):');
      console.log(`- scrapeDuration: ${formatMs(metrics.scrapeDurationMs)}`);
      console.log(`- generationDuration: ${formatMs(metrics.generationDurationMs)}`);
      console.log(`- totalDuration: ${formatMs(metrics.totalDurationMs)} (computed from DB timestamps)`);
      console.log(`- wallClockEndToEnd: ${formatMs(totalMs)}`);

      // Also print raw stage timings (if present)
      const stagePairs: Array<[string, string]> = [
        ['story', 'storyStartedAtMs'],
        ['tts', 'ttsStartedAtMs'],
        ['subtitles', 'subtitlesStartedAtMs'],
        ['render', 'renderStartedAtMs'],
      ];
      console.log('\nStage starts (ms since epoch):');
      for (const [label, key] of stagePairs) {
        const v = timings[key];
        if (typeof v === 'number') console.log(`- ${label}: ${v}`);
      }

      console.log('\nAssets:');
      console.log(`- videoUrl: ${videoUrl}`);

      return;
    }

    if (nowMs() - pollStart > maxWaitMs) {
      throw new Error(`Timed out after ${formatMs(maxWaitMs)}`);
    }

    await sleep(pollIntervalMs);
  }
}

main().catch((err) => {
  console.error('\nSmoke test failed:', err);
  process.exit(1);
});
