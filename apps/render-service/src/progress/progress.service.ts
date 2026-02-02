import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqplib from 'amqplib';
import type { Connection, Channel } from 'amqplib';
import {
  ProgressUpdate,
  ProgressReporter,
  ProgressConfig,
  DEFAULT_PROGRESS_CONFIG,
  RenderStage,
} from './progress.types';

/**
 * Service for publishing progress updates to RabbitMQ
 */
@Injectable()
export class ProgressService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProgressService.name);
  private readonly config: ProgressConfig;
  private readonly rabbitmqUrl: string;
  private connection: any | null = null;
  private channel: any | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isConnected = false;
  private isShuttingDown = false;

  // Throttling state per job
  private lastUpdateTime = new Map<string, number>();
  private pendingUpdates = new Map<string, ProgressUpdate>();
  private flushInterval: NodeJS.Timeout | null = null;

  constructor(private readonly configService: ConfigService) {
    this.rabbitmqUrl = this.configService.get<string>('RABBITMQ_URL', 'amqp://localhost:5672');
    this.config = {
      ...DEFAULT_PROGRESS_CONFIG,
      minIntervalMs: this.configService.get<number>('PROGRESS_MIN_INTERVAL_MS', 500),
      includeStats: this.configService.get<boolean>('PROGRESS_INCLUDE_STATS', true),
      queueName: this.configService.get<string>('PROGRESS_QUEUE_NAME', 'render-progress'),
    };
  }

  async onModuleInit(): Promise<void> {
    await this.connect();
    // Start flush interval for throttled updates
    this.flushInterval = setInterval(() => this.flushPendingUpdates(), this.config.minIntervalMs);
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true;
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    // Flush any remaining updates before shutdown
    await this.flushPendingUpdates();
    await this.disconnect();
  }

  /**
   * Connect to RabbitMQ
   */
  private async connect(): Promise<void> {
    if (this.isConnected || this.isShuttingDown) {
      return;
    }

    try {
      this.logger.log(`Connecting to RabbitMQ for progress updates: ${this.maskUrl(this.rabbitmqUrl)}`);
      this.connection = await amqplib.connect(this.rabbitmqUrl);
      this.channel = await this.connection.createChannel();

      // Setup error handlers
      this.connection.on('error', (err) => {
        this.logger.error('RabbitMQ connection error:', err);
      });

      this.connection.on('close', () => {
        if (this.isShuttingDown) return;
        this.isConnected = false;
        this.channel = null;
        this.connection = null;
        this.logger.warn('RabbitMQ connection closed');
        this.scheduleReconnect();
      });

      // Assert progress queue
      await this.channel.assertQueue(this.config.queueName, {
        durable: true,
        arguments: {
          'x-message-ttl': 86400000, // 24 hour TTL for progress messages
        },
      });

      this.isConnected = true;
      this.logger.log(`Connected to RabbitMQ progress queue: ${this.config.queueName}`);
    } catch (error) {
      this.logger.error('Failed to connect to RabbitMQ for progress:', error);
      this.scheduleReconnect();
    }
  }

  /**
   * Schedule reconnection attempt
   */
  private scheduleReconnect(): void {
    if (this.isShuttingDown || this.reconnectTimer) return;

    this.logger.warn('Scheduling RabbitMQ reconnect in 5s');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, 5000);
  }

  /**
   * Disconnect from RabbitMQ
   */
  private async disconnect(): Promise<void> {
    try {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }

      if (this.channel) {
        await this.channel.close();
        this.channel = null;
      }

      if (this.connection) {
        await this.connection.close();
        this.connection = null;
      }

      this.isConnected = false;
      this.logger.log('Disconnected from RabbitMQ');
    } catch (error) {
      this.logger.error('Error disconnecting from RabbitMQ:', error);
    }
  }

  /**
   * Publish a progress update
   * Updates are throttled based on config.minIntervalMs
   */
  async publishProgress(update: Omit<ProgressUpdate, 'timestamp'>): Promise<void> {
    const fullUpdate: ProgressUpdate = {
      ...update,
      timestamp: Date.now(),
    };

    const lastUpdate = this.lastUpdateTime.get(update.jobId);
    const now = Date.now();

    // If enough time has passed, send immediately
    if (!lastUpdate || now - lastUpdate >= this.config.minIntervalMs) {
      await this.sendUpdate(fullUpdate);
      this.lastUpdateTime.set(update.jobId, now);
      return;
    }

    // Otherwise, queue for later
    this.pendingUpdates.set(update.jobId, fullUpdate);
  }

  /**
   * Publish progress update immediately (bypass throttling)
   * Use for important updates like completion or failure
   */
  async publishProgressImmediate(update: Omit<ProgressUpdate, 'timestamp'>): Promise<void> {
    const fullUpdate: ProgressUpdate = {
      ...update,
      timestamp: Date.now(),
    };
    await this.sendUpdate(fullUpdate);
    this.lastUpdateTime.set(update.jobId, Date.now());
    // Remove any pending update for this job
    this.pendingUpdates.delete(update.jobId);
  }

  /**
   * Create a progress reporter for a specific job
   */
  createReporter(jobId: string): ProgressReporter {
    return {
      report: async (update) => {
        await this.publishProgress({
          ...update,
          jobId,
        });
      },
      complete: async (result) => {
        await this.publishProgressImmediate({
          jobId,
          progress: 100,
          stage: 'completed',
          message: 'Render completed successfully',
          metadata: { stats: result as any },
        });
      },
      fail: async (error, code) => {
        const errorMessage = error instanceof Error ? error.message : String(error);
        await this.publishProgressImmediate({
          jobId,
          progress: 0,
          stage: 'failed',
          message: `Render failed: ${errorMessage}`,
          metadata: {
            error: {
              code: code || 'RENDER_ERROR',
              message: errorMessage,
              stack: error instanceof Error ? error.stack : undefined,
            },
          },
        });
      },
    };
  }

  /**
   * Send update to RabbitMQ
   */
  private async sendUpdate(update: ProgressUpdate): Promise<void> {
    if (!this.isConnected || !this.channel) {
      this.logger.debug(`Progress update queued (not connected): ${update.jobId} - ${update.stage}`);
      return;
    }

    try {
      const message = Buffer.from(JSON.stringify(update));
      const sent = this.channel.sendToQueue(this.config.queueName, message, {
        persistent: true,
        timestamp: update.timestamp,
        headers: {
          'x-job-id': update.jobId,
          'x-stage': update.stage,
        },
      });

      if (sent) {
        this.logger.debug(`Progress update sent: ${update.jobId} - ${update.stage} (${update.progress}%)`);
      } else {
        this.logger.warn(`Failed to send progress update (channel write buffer full): ${update.jobId}`);
      }
    } catch (error) {
      this.logger.error(`Failed to send progress update: ${update.jobId}`, error);
    }
  }

  /**
   * Flush pending throttled updates
   */
  private async flushPendingUpdates(): Promise<void> {
    if (this.pendingUpdates.size === 0) return;

    const now = Date.now();
    const updatesToSend: ProgressUpdate[] = [];

    for (const [jobId, update] of this.pendingUpdates.entries()) {
      const lastUpdate = this.lastUpdateTime.get(jobId);
      if (!lastUpdate || now - lastUpdate >= this.config.minIntervalMs) {
        updatesToSend.push(update);
        this.pendingUpdates.delete(jobId);
      }
    }

    // Send updates in parallel
    await Promise.all(updatesToSend.map(update => this.sendUpdate(update)));

    // Update last update times
    for (const update of updatesToSend) {
      this.lastUpdateTime.set(update.jobId, now);
    }
  }

  /**
   * Get service health status
   */
  getHealth(): { connected: boolean; queueName: string; pendingUpdates: number } {
    return {
      connected: this.isConnected,
      queueName: this.config.queueName,
      pendingUpdates: this.pendingUpdates.size,
    };
  }

  /**
   * Mask RabbitMQ URL for logging
   */
  private maskUrl(url: string): string {
    try {
      const parsed = new URL(url);
      if (parsed.password) {
        parsed.password = '***';
      }
      return parsed.toString();
    } catch {
      return url;
    }
  }
}
