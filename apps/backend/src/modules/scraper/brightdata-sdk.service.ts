/**
 * BrightData SDK Service
 * Official Bright Data SDK integration for web scraping
 * Documentation: https://docs.brightdata.com/api-reference/SDK-JS
 * GitHub: https://github.com/brightdata/sdk-js
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { bdclient } from '@brightdata/sdk';

@Injectable()
export class BrightDataSdkService implements OnModuleInit {
  private readonly logger = new Logger(BrightDataSdkService.name);
  private client: bdclient | null = null;
  private readonly apiKey?: string;
  private readonly webUnlockerZone?: string;

  constructor() {
    this.apiKey = process.env.BRIGHTDATA_API_KEY;
    this.webUnlockerZone = process.env.BRIGHTDATA_WEB_UNLOCKER_ZONE;

    if (!this.apiKey) {
      this.logger.warn('BRIGHTDATA_API_KEY not configured - SDK will be disabled');
    }
  }

  async onModuleInit(): Promise<void> {
    if (!this.apiKey) {
      this.logger.warn('BrightData SDK not initialized (missing BRIGHTDATA_API_KEY)');
      return;
    }

    try {
      const config: Record<string, any> = {
        apiKey: this.apiKey,
        autoCreateZones: false, // Don't auto-create, use existing zones
        logLevel: 'WARNING',
        verbose: false,
      };

      // Use configured webUnlockerZone from environment
      if (this.webUnlockerZone) {
        config.webUnlockerZone = this.webUnlockerZone;
      }

      this.client = new bdclient(config);
      this.logger.log('BrightData SDK initialized successfully');

      // List zones to verify connection
      const zones = await this.client.listZones();
      this.logger.log(`Found ${zones.length} BrightData zones: ${zones.map((z: any) => z.zone).join(', ')}`);
    } catch (error: any) {
      this.logger.error(`Failed to initialize BrightData SDK: ${error?.message || error}`);
      this.logger.error(`Error details: ${JSON.stringify(error)}`);
      this.client = null;
    }
  }

  /**
   * Check if SDK is ready
   */
  isReady(): boolean {
    return this.client !== null;
  }

  /**
   * Scrape a single URL using BrightData SDK
   * @param url URL to scrape
   * @param options Scraping options
   * @returns HTML content
   */
  async scrapeUrl(url: string, options: {
    format?: 'json' | 'raw';
    dataFormat?: 'html' | 'markdown' | 'screenshot';
    country?: string;
    method?: 'GET' | 'POST';
    timeout?: number;
  } = {}): Promise<string> {
    if (!this.client) {
      throw new Error('BrightData SDK not initialized');
    }

    this.logger.log(`Scraping via BrightData SDK: ${url}`);

    try {
      const startTime = Date.now();
      const result = await this.client.scrape(url, {
        format: options.format || 'raw',
        dataFormat: options.dataFormat || 'html',
        country: options.country || 'be',
        method: options.method || 'GET',
        timeout: options.timeout || 30000,
      });

      const duration = Date.now() - startTime;
      this.logger.log(`BrightData SDK scrape completed in ${duration}ms: ${String(result).length} chars`);

      // Result is a string when format='raw'
      return String(result);
    } catch (error: any) {
      this.logger.error(`BrightData SDK scrape failed: ${error?.message || error}`);
      throw error;
    }
  }

  /**
   * Scrape multiple URLs in parallel using BrightData SDK
   * @param urls URLs to scrape
   * @param options Scraping options
   * @returns Array of HTML content
   */
  async scrapeUrls(urls: string[], options: {
    format?: 'json' | 'raw';
    dataFormat?: 'html' | 'markdown' | 'screenshot';
    country?: string;
    method?: 'GET' | 'POST';
    concurrency?: number;
    timeout?: number;
  } = {}): Promise<string[]> {
    if (!this.client) {
      throw new Error('BrightData SDK not initialized');
    }

    this.logger.log(`Scraping ${urls.length} URLs via BrightData SDK`);

    try {
      const startTime = Date.now();
      const results = await this.client.scrape(urls, {
        format: options.format || 'raw',
        dataFormat: options.dataFormat || 'html',
        country: options.country || 'be',
        method: options.method || 'GET',
        concurrency: options.concurrency || 3,
        timeout: options.timeout || 30000,
      });

      const duration = Date.now() - startTime;
      this.logger.log(`BrightData SDK parallel scrape completed in ${duration}ms`);

      return results.map(r => String(r));
    } catch (error: any) {
      this.logger.error(`BrightData SDK parallel scrape failed: ${error?.message || error}`);
      throw error;
    }
  }

  /**
   * Scrape URL and return structured content
   * @param url URL to scrape
   * @param options Scraping options
   * @returns Scraped content with metadata
   */
  async scrapeStructured(url: string, options: {
    country?: string;
    method?: 'GET' | 'POST';
    timeout?: number;
  } = {}): Promise<{
    url: string;
    content: string;
    title: string;
    metadata: {
      source: string;
      duration: number;
      timestamp: string;
    };
  }> {
    if (!this.client) {
      throw new Error('BrightData SDK not initialized');
    }

    this.logger.log(`Structured scraping via BrightData SDK: ${url}`);

    try {
      const startTime = Date.now();
      const result = await this.client.scrape(url, {
        format: 'json',
        dataFormat: 'markdown',
        country: options.country || 'be',
        method: options.method || 'GET',
        timeout: options.timeout || 30000,
      });

      const duration = Date.now() - startTime;
      this.logger.log(`BrightData SDK structured scrape completed in ${duration}ms`);

      // Extract content from result
      const content = String(result);

      return {
        url,
        content,
        title: '',
        metadata: {
          source: 'brightdata-sdk',
          duration,
          timestamp: new Date().toISOString(),
        },
      };
    } catch (error: any) {
      this.logger.error(`BrightData SDK structured scrape failed: ${error?.message || error}`);
      throw error;
    }
  }

  /**
   * List all available zones in the BrightData account
   */
  async listZones(): Promise<any[]> {
    if (!this.client) {
      throw new Error('BrightData SDK not initialized');
    }

    try {
      const zones = await this.client.listZones();
      return zones;
    } catch (error: any) {
      this.logger.error(`Failed to list zones: ${error?.message || error}`);
      throw error;
    }
  }
}
