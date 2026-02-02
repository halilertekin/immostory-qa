import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VideoGeneratorService } from '../video-generator/video-generator.service';

export interface WorkerConfig {
  maxConcurrent: number;
  maxMemoryMB: number;
  maxWorkers: number;
  workerTimeout: number;
  idleTimeout: number;
}

export interface RenderWorker {
  id: string;
  pid?: number;
  status: 'idle' | 'busy' | 'starting' | 'stopping';
  currentJob?: string;
  startTime?: number;
  renderCount: number;
  memoryUsageMB: number;

  render(task: any): Promise<any>;
  shutdown(): Promise<void>;
  isHealthy(): boolean;
}

@Injectable()
export class WorkerPool implements OnModuleDestroy {
  private readonly logger = new Logger(WorkerPool.name);
  private workers: Map<string, RenderWorker> = new Map();
  private queue: Array<{ task: any; resolve: (worker: RenderWorker) => void }> = [];
  private readonly config: WorkerConfig;

  constructor(
    private readonly configService: ConfigService,
    private readonly videoGenerator: VideoGeneratorService,
  ) {
    this.config = {
      maxConcurrent: configService.get<number>('RENDER_MAX_CONCURRENT', 2),
      maxMemoryMB: configService.get<number>('RENDER_MAX_MEMORY_MB', 4096),
      maxWorkers: configService.get<number>('RENDER_MAX_WORKERS', 4),
      workerTimeout: configService.get<number>('RENDER_WORKER_TIMEOUT', 600000),
      idleTimeout: configService.get<number>('RENDER_IDLE_TIMEOUT', 300000),
    };

    this.logger.log(`WorkerPool initialized with config:`, this.config);
  }

  async onModuleDestroy() {
    await this.shutdownAll();
  }

  /**
   * Acquire worker from pool (blocks if none available)
   */
  async acquire(): Promise<RenderWorker> {
    // Find idle worker
    const idleWorker = Array.from(this.workers.values()).find(
      (w) => w.status === 'idle'
    );

    if (idleWorker) {
      idleWorker.status = 'busy';
      this.logger.debug(`Worker ${idleWorker.id} acquired`);
      return idleWorker;
    }

    // Create new worker if under limit
    if (this.workers.size < this.config.maxWorkers) {
      const worker = await this.createWorker();
      worker.status = 'busy';
      this.logger.debug(`New worker ${worker.id} created and acquired`);
      return worker;
    }

    // Wait for available worker
    this.logger.debug(`No workers available, waiting...`);
    return new Promise((resolve) => {
      this.queue.push({ resolve, task: null as any });
    });
  }

  /**
   * Release worker back to pool
   */
  release(worker: RenderWorker): void {
    worker.status = 'idle';
    worker.currentJob = undefined;
    worker.renderCount++;

    // Process queued tasks
    const queued = this.queue.shift();
    if (queued) {
      worker.status = 'busy';
      queued.resolve(worker);
    }

    this.logger.debug(`Worker ${worker.id} released (renders: ${worker.renderCount})`);
  }

  /**
   * Create new render worker
   */
  private async createWorker(): Promise<RenderWorker> {
    const workerId = `worker-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const logger = this.logger;
    const videoGenerator = this.videoGenerator;
    const workers = this.workers;
    const workerTimeout = this.config.workerTimeout;

    const worker: RenderWorker = {
      id: workerId,
      status: 'starting',
      renderCount: 0,
      memoryUsageMB: 0,

      async render(task: any): Promise<any> {
        const startTime = Date.now();
        logger.log(`[${workerId}] Starting render for job ${task.jobId} (timeout: ${workerTimeout}ms)`);

        // Create timeout promise for worker-level timeout enforcement
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => {
            reject(new Error(`Worker timeout: Render exceeded ${workerTimeout}ms for job ${task.jobId}`));
          }, workerTimeout);
        });

        // Race between actual render and timeout
        const renderPromise = (async () => {
          // Actual rendering using VideoGeneratorService
          const result = await videoGenerator.generateVideo(
            task.jobId,
            task.listing,
            task.options
          );

          const duration = Date.now() - startTime;
          logger.log(`[${workerId}] Render completed for job ${task.jobId} (${duration}ms)`);

          return result;
        })();

        try {
          return await Promise.race([renderPromise, timeoutPromise]);
        } catch (error) {
          const elapsed = Date.now() - startTime;
          if (error instanceof Error && error.message.includes('Worker timeout')) {
            logger.error(`[${workerId}] Render timed out for job ${task.jobId} after ${elapsed}ms`);
          } else {
            logger.error(`[${workerId}] Render failed for job ${task.jobId}:`, error);
          }
          throw error;
        }
      },

      async shutdown(): Promise<void> {
        logger.debug(`[${workerId}] Shutting down worker`);
        workers.delete(workerId);
      },

      isHealthy(): boolean {
        return worker.status !== 'stopping';
      },
    };

    this.workers.set(workerId, worker);
    worker.status = 'idle';

    this.logger.log(`Worker ${workerId} created (total: ${this.workers.size}/${this.config.maxWorkers})`);
    return worker;
  }

  /**
   * Get pool statistics
   */
  getAvailableCount(): number {
    return Array.from(this.workers.values()).filter(
      (w) => w.status === 'idle'
    ).length;
  }

  getActiveCount(): number {
    return Array.from(this.workers.values()).filter(
      (w) => w.status === 'busy'
    ).length;
  }

  getTotalCount(): number {
    return this.workers.size;
  }

  /**
   * Get all workers info
   */
  getWorkersInfo(): Array<{ id: string; status: string; renderCount: number; currentJob?: string }> {
    return Array.from(this.workers.values()).map(w => ({
      id: w.id,
      status: w.status,
      renderCount: w.renderCount,
      currentJob: w.currentJob,
    }));
  }

  /**
   * Shutdown all workers gracefully
   */
  private async shutdownAll(): Promise<void> {
    this.logger.log('Shutting down all workers...');
    const shutdownPromises = Array.from(this.workers.values()).map((w) =>
      w.shutdown().catch((err) => this.logger.error(`Worker ${w.id} shutdown error:`, err))
    );
    await Promise.all(shutdownPromises);
    this.workers.clear();
    this.logger.log('All workers shut down');
  }

  /**
   * Shutdown idle workers (for resource optimization)
   */
  async shutdownIdleWorkers(): Promise<void> {
    const idleWorkers = Array.from(this.workers.values()).filter(
      (w) => w.status === 'idle' && w.renderCount === 0
    );

    this.logger.log(`Shutting down ${idleWorkers.length} idle workers`);

    for (const worker of idleWorkers) {
      await worker.shutdown();
    }
  }
}
