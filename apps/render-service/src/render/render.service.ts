import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RenderManager } from './render-manager.service';
import { WorkerPool } from './worker-pool.service';

export interface RenderTask {
  jobId: string;
  listing: any;
  options: any;
  priority?: 'high' | 'normal' | 'low';
  timeout?: number;
  retryCount?: number;
  maxRetries?: number;
}

export interface RenderResult {
  jobId: string;
  videoPath: string;
  duration: number;
  metadata: any;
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
export class RenderService {
  private readonly logger = new Logger(RenderService.name);
  private startTime = Date.now();

  constructor(
    private readonly config: ConfigService,
    private readonly renderManager: RenderManager,
    private readonly workerPool: WorkerPool,
  ) {
    this.logger.log('RenderService initialized');
    this.logger.log(`Max Workers: ${this.config.get('RENDER_MAX_WORKERS', 4)}`);
    this.logger.log(`Max Concurrent: ${this.config.get('RENDER_MAX_CONCURRENT', 2)}`);
  }

  /**
   * Get service health status
   */
  getHealth(): RenderHealth {
    return this.renderManager.getHealth();
  }

  /**
   * Get render metrics
   */
  getMetrics(): RenderMetrics {
    return this.renderManager.getMetrics();
  }

  /**
   * Execute render task via RenderManager
   */
  async executeRender(task: RenderTask): Promise<RenderResult> {
    return this.renderManager.executeRender(task);
  }

  /**
   * Cancel active render
   */
  async cancelRender(jobId: string): Promise<boolean> {
    return this.renderManager.cancelRender(jobId);
  }

  /**
   * Get worker pool statistics
   */
  getWorkerStats() {
    return this.workerPool.getWorkersInfo();
  }

  /**
   * Shutdown idle workers (for resource optimization)
   */
  async shutdownIdleWorkers(): Promise<void> {
    return this.workerPool.shutdownIdleWorkers();
  }
}
