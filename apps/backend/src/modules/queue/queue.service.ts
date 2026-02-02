import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, Channel } from 'amqplib';
import { sanitizeUrlForLogs } from '../../common/utils/sanitize-url';

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private connection: any | null = null;
  private channel: Channel | null = null;
  private readonly rabbitmqUrl: string;
  private readonly rabbitmqUrlForLogs: string;
  private isConnected = false;
  private isShuttingDown = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(private readonly config: ConfigService) {
    this.rabbitmqUrl = this.config.get<string>('RABBITMQ_URL', 'amqp://localhost:5672');
    this.rabbitmqUrlForLogs = sanitizeUrlForLogs(this.rabbitmqUrl);
  }

  async onModuleInit() {
    await this.connect();
  }

  async onModuleDestroy() {
    this.isShuttingDown = true;
    await this.disconnect();
  }

  /**
   * Connect to RabbitMQ
   */
  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    try {
      this.logger.log(`Connecting to RabbitMQ: ${this.rabbitmqUrlForLogs}`);
      this.connection = await connect(this.rabbitmqUrl, { timeout: 5000 });
      this.channel = await this.connection.createChannel();

      this.connection.on('error', (err: any) => {
        this.logger.error('RabbitMQ connection error:', err);
      });

      this.connection.on('close', () => {
        if (this.isShuttingDown) return;
        this.isConnected = false;
        this.channel = null;
        this.connection = null;
        this.logger.warn('RabbitMQ connection closed');
        this.scheduleReconnect('close');
      });

      // Declare exchanges
      await this.channel.assertExchange('video', 'direct', { durable: true });
      await this.channel.assertExchange('social', 'direct', { durable: true });
      await this.channel.assertExchange('scrape', 'direct', { durable: true });

      // Declare queues
      await this.channel.assertQueue('video-generate', { durable: true });
      await this.channel.assertQueue('social-publish', { durable: true });
      await this.channel.assertQueue('scrape-jobs', { durable: true });

      // Declare render-progress queue for real-time progress updates
      await this.channel.assertQueue('render-progress', {
        durable: true,
        arguments: {
          'x-message-ttl': 86400000, // 24 hour TTL for progress messages
        },
      });

      // Bind queues to exchanges
      await this.channel.bindQueue('video-generate', 'video', 'video');
      await this.channel.bindQueue('social-publish', 'social', 'social');
      await this.channel.bindQueue('scrape-jobs', 'scrape', 'scrape');

      this.isConnected = true;
      this.logger.log(`Connected to RabbitMQ: ${this.rabbitmqUrlForLogs}`);
    } catch (error) {
      this.logger.error(`Failed to connect to RabbitMQ: ${this.rabbitmqUrlForLogs}`, error as any);
      this.scheduleReconnect('connect_error');
      // Don't throw - allow app to run without RabbitMQ in development
    }
  }

  private scheduleReconnect(reason: string) {
    if (this.isShuttingDown) return;
    if (this.reconnectTimer) return;
    this.logger.warn(`RabbitMQ reconnect scheduled in 5s (reason=${reason})`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, 5000);
  }

  /**
   * Disconnect from RabbitMQ
   */
  async disconnect(): Promise<void> {
    try {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.channel) {
        await this.channel.close();
      }
      if (this.connection) {
        await this.connection.close();
      }
      this.isConnected = false;
      this.logger.log('Disconnected from RabbitMQ');
    } catch (error) {
      this.logger.error('Error disconnecting from RabbitMQ:', error);
    }
  }

  /**
   * Check if QueueService is connected to RabbitMQ
   */
  isReady(): boolean {
    return this.isConnected && this.channel !== null;
  }

  /**
   * Publish message to video queue
   */
  async publishVideo(videoId: string, data: Record<string, unknown>): Promise<boolean> {
    return this.publish('video', 'video', Buffer.from(JSON.stringify({ videoId, ...data })));
  }

  /**
   * Publish message to social queue
   */
  async publishSocial(postId: string, data: Record<string, unknown>): Promise<boolean> {
    return this.publish('social', 'social', Buffer.from(JSON.stringify({ postId, ...data })));
  }

  /**
   * Publish message to scrape queue
   */
  async publishScrape(source: string, data: Record<string, unknown>): Promise<boolean> {
    return this.publish('scrape', 'scrape', Buffer.from(JSON.stringify({ source, ...data })));
  }

  /**
   * Publish message to render service queue (isolated rendering)
   */
  async publishRenderJob(jobId: string, data: Record<string, unknown>): Promise<boolean> {
    if (!this.isConnected || !this.channel) {
      this.logger.warn('Not connected to RabbitMQ, skipping render job publish');
      return false;
    }

    try {
      // Declare render-jobs queue if not exists
      await this.channel.assertQueue('render-jobs', { durable: true });

      // Publish directly to render-jobs queue
      return this.channel.sendToQueue(
        'render-jobs',
        Buffer.from(JSON.stringify({ jobId, ...data })),
        { persistent: true }
      );
    } catch (error) {
      this.logger.error('Failed to publish render job:', error);
      return false;
    }
  }

  /**
   * Check if an error is permanent (should not be retried)
   */
  private isPermanentError(error: any): boolean {
    const message = (error?.message || String(error)).toLowerCase();
    const permanentPatterns = [
      'renderengine',
      'render engine',
      'not found',
      'invalid input',
      'validation failed',
      'not implemented',
      'not supported',
      'invalid config',
      'missing required',
      'permission denied',
      'unauthorized',
      'forbidden',
    ];
    return permanentPatterns.some(pattern => message.includes(pattern));
  }

  /**
   * Get retry count from message headers
   */
  private getRetryCount(msg: any): number {
    const headers = msg.properties?.headers || {};
    return Number(headers['x-retry-count'] || 0);
  }

  /**
   * Generic consume method with intelligent retry handling
   */
  async consume(
    queue: string,
    onMessage: (msg: any) => Promise<void>,
    prefetch = 1,
  ): Promise<void> {
    if (!this.isConnected || !this.channel) {
      this.logger.warn('Not connected to RabbitMQ, cannot consume');
      return;
    }

    const MAX_RETRIES = 3;

    try {
      await this.channel.prefetch(prefetch);
      await this.channel.consume(
        queue,
        async (msg) => {
          if (!msg) return;
          try {
            const content = JSON.parse(msg.content.toString());
            await onMessage(content);
            this.channel?.ack(msg);
          } catch (error: any) {
            this.logger.error(`Error processing message from ${queue}:`, error);

            // Check if this is a permanent error that should not be retried
            if (this.isPermanentError(error)) {
              this.logger.warn(
                `Permanent error detected, rejecting message without requeue: ${error?.message || error}`,
              );
              this.channel?.reject(msg, false); // false = no requeue
              return;
            }

            // Check retry count for transient errors
            const retryCount = this.getRetryCount(msg);
            if (retryCount >= MAX_RETRIES) {
              this.logger.warn(
                `Max retries (${MAX_RETRIES}) reached for message, rejecting: ${error?.message || error}`,
              );
              this.channel?.reject(msg, false); // false = no requeue
              return;
            }

            // Transient error with retries remaining - nack with requeue
            // Note: This will requeue immediately. For exponential backoff,
            // consider using a dead-letter exchange with TTL
            this.logger.warn(
              `Transient error (retry ${retryCount + 1}/${MAX_RETRIES}), requeueing: ${error?.message || error}`,
            );
            this.channel?.nack(msg, false, true); // true = requeue
          }
        },
        { noAck: false },
      );
      this.logger.log(`Started consuming from ${queue} with prefetch ${prefetch}`);
    } catch (error) {
      this.logger.error(`Failed to start consuming from ${queue}:`, error);
    }
  }

  private async publish(
    exchange: string,
    routingKey: string,
    content: Buffer,
  ): Promise<boolean> {
    if (!this.isConnected || !this.channel) {
      this.logger.warn('Not connected to RabbitMQ, skipping publish');
      return false;
    }

    try {
      return this.channel.publish(exchange, routingKey, content, {
        persistent: true,
      });
    } catch (error) {
      this.logger.error('Failed to publish message:', error);
      return false;
    }
  }
}
