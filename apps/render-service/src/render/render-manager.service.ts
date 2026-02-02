import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WorkerPool } from './worker-pool.service';
import { VideoGeneratorService } from '../video-generator/video-generator.service';

export interface RenderTask {
  jobId: string;
  listing: any;
  options: {
    language: 'nl' | 'fr' | 'en';
    style: 'reels' | 'landscape' | 'square';
    duration: number;
    storyStyle?: string;
    motionProfile?: 'classic' | 'modern';
    renderer?: 'ffmpeg' | 'remotion';
    voiceId?: string;
    musicId?: string;
    musicVolume?: number;
    avatarConfig?: any;
  };
  priority?: 'high' | 'normal' | 'low';
  timeout?: number;
  retryCount?: number;
  maxRetries?: number;
}

export interface RenderResult {
  jobId: string;
  videoPath: string;
  duration: number;
  metadata: {
    width: number;
    height: number;
    format?: string;
  };
  renderTimeMs: number;
}

export interface RenderHealth {
  status: 'ok' | 'degraded';
  activeWorkers: number;
  availableWorkers: number;
  totalWorkers: number;
  queueDepth: number;
}

export interface RenderMetrics {
  activeRenders: number;
  availableWorkers: number;
  totalWorkers: number;
  queueDepth: number;
  avgRenderTime: number;
  uptime: number;
}

@Injectable()
export class RenderManager {
  private readonly logger = new Logger(RenderManager.name);
  private activeRenders = new Map<string, Promise<RenderResult>>();
  private startTime = Date.now();
  private renderHistory: number[] = [];

  constructor(
    private readonly config: ConfigService,
    private readonly workerPool: WorkerPool,
    private readonly videoGenerator: VideoGeneratorService,
  ) {
    this.logger.log('RenderManager initialized');
  }

  async executeRender(task: RenderTask): Promise<RenderResult> {
    const startTime = Date.now();

    try {
      this.logger.log(`[${task.jobId}] Starting render (${task.options.renderer || 'remotion'})`);

      // Acquire worker
      const worker = await this.workerPool.acquire();
      this.logger.log(`[${task.jobId}] Worker acquired: ${worker.id}`);

      // Execute actual render
      const renderPromise = worker.render(task);
      this.activeRenders.set(task.jobId, renderPromise);

      const result = await renderPromise;
      this.activeRenders.delete(task.jobId);

      const renderTime = Date.now() - startTime;
      this.recordRenderTime(renderTime);
      this.workerPool.release(worker);

      this.logger.log(`[${task.jobId}] Render complete in ${renderTime}ms`);

      return { ...result, renderTimeMs: renderTime };
    } catch (error) {
      this.activeRenders.delete(task.jobId);
      this.logger.error(`[${task.jobId}] Render failed:`, error);
      throw error;
    }
  }

  async cancelRender(jobId: string): Promise<boolean> {
    const renderPromise = this.activeRenders.get(jobId);
    if (!renderPromise) return false;

    this.activeRenders.delete(jobId);
    this.logger.log(`[${jobId}] Render cancelled`);
    return true;
  }

  getHealth(): RenderHealth {
    const activeWorkers = this.activeRenders.size;
    const maxWorkers = this.config.get<number>('RENDER_MAX_WORKERS', 4);

    return {
      status: activeWorkers < maxWorkers ? 'ok' : 'degraded',
      activeWorkers,
      availableWorkers: Math.max(0, maxWorkers - activeWorkers),
      totalWorkers: maxWorkers,
      queueDepth: 0,
    };
  }

  getMetrics(): RenderMetrics {
    const avgRenderTime =
      this.renderHistory.length > 0
        ? this.renderHistory.reduce((a, b) => a + b, 0) / this.renderHistory.length
        : 0;

    return {
      activeRenders: this.activeRenders.size,
      availableWorkers: Math.max(0, this.config.get<number>('RENDER_MAX_WORKERS', 4) - this.activeRenders.size),
      totalWorkers: this.config.get<number>('RENDER_MAX_WORKERS', 4),
      queueDepth: 0,
      avgRenderTime,
      uptime: (Date.now() - this.startTime) / 1000,
    };
  }

  private recordRenderTime(durationMs: number): void {
    this.renderHistory.push(durationMs);
    if (this.renderHistory.length > 100) {
      this.renderHistory.shift();
    }
  }
}
