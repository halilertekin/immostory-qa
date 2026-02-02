import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { sanitizeUrlForLogs } from '../utils/sanitize-url';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private client: Redis | null = null;

  constructor(private readonly config: ConfigService) {
    const redisUrl = this.config.get<string>('redis.url');
    if (redisUrl) {
      this.logger.log(`Redis configured: ${sanitizeUrlForLogs(redisUrl)}`);
      this.client = new Redis(redisUrl, { maxRetriesPerRequest: 2 });

      this.client.on('connect', () => {
        this.logger.log('Redis socket connected');
      });

      this.client.on('ready', () => {
        this.logger.log('Redis ready (commands accepted)');
      });

      this.client.on('reconnecting', (timeMs: number) => {
        this.logger.warn(`Redis reconnecting in ${timeMs}ms`);
      });

      this.client.on('end', () => {
        this.logger.warn('Redis connection ended');
      });

      this.client.on('error', (error) => {
        this.logger.warn(`Redis error: ${error.message}`);
      });
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }

  async get(key: string): Promise<string | null> {
    if (!this.client) return null;
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.client) return;
    if (ttlSeconds) {
      await this.client.set(key, value, 'EX', ttlSeconds);
      return;
    }
    await this.client.set(key, value);
  }

  async del(key: string): Promise<void> {
    if (!this.client) return;
    await this.client.del(key);
  }
}
