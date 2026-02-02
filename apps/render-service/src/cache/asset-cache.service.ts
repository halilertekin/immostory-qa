import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import * as https from 'https';
import * as http from 'http';

export interface AssetCacheEntry {
  url: string;
  localPath: string;
  hash: string;
  size: number;
  contentType: string | null;
  downloadedAt: number;
  lastAccessedAt: number;
  accessCount: number;
}

export interface AssetDownloadOptions {
  timeout?: number;
  retries?: number;
  maxSize?: number;
  allowedTypes?: string[];
}

export interface AssetDownloadResult {
  url: string;
  localPath: string;
  size: number;
  contentType: string | null;
  fromCache: boolean;
  downloadTimeMs: number;
}

export interface AssetCacheStats {
  totalAssets: number;
  totalSizeMB: number;
  cacheDir: string;
  hits: number;
  misses: number;
}

/**
 * Asset Preloading and Caching Service
 * 
 * Downloads and caches remote assets (images, audio) locally before rendering.
 * Features:
 * - Local file system cache
 * - File size validation
 * - Format/content-type validation
 * - Timeout and retry logic
 * - LRU-style access tracking
 */
@Injectable()
export class AssetCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AssetCacheService.name);
  private cache = new Map<string, AssetCacheEntry>();
  private readonly cacheDir: string;
  private readonly defaultTimeout: number;
  private readonly defaultRetries: number;
  private readonly maxFileSize: number;
  private readonly allowedImageTypes: string[];
  private readonly allowedAudioTypes: string[];
  private hits = 0;
  private misses = 0;

  private readonly enabled: boolean;

  constructor(private readonly config: ConfigService) {
    // Allow disabling asset cache entirely via env variable
    // Note: file:// protocol doesn't work in Remotion's headless browser
    this.enabled = this.config.get<string>('ASSET_CACHE_ENABLED', 'false') !== 'false';

    this.cacheDir = this.config.get<string>('ASSET_CACHE_DIR', path.join(process.cwd(), 'tmp', 'assets'));
    this.defaultTimeout = parseInt(this.config.get<string>('ASSET_DOWNLOAD_TIMEOUT_MS', '30000'), 10) || 30000;
    this.defaultRetries = parseInt(this.config.get<string>('ASSET_DOWNLOAD_RETRIES', '3'), 10) || 3;
    this.maxFileSize = parseInt(this.config.get<string>('ASSET_MAX_SIZE_MB', '100'), 10) * 1024 * 1024 || 100 * 1024 * 1024;

    // Allowed MIME types
    this.allowedImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
    this.allowedAudioTypes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/aac'];

    this.logger.log(`AssetCache initialized (enabled: ${this.enabled}, dir: ${this.cacheDir}, maxSize: ${this.maxFileSize / 1024 / 1024}MB)`);
  }

  async onModuleInit(): Promise<void> {
    // Ensure cache directory exists
    try {
      await fs.promises.mkdir(this.cacheDir, { recursive: true });
      this.logger.log(`Asset cache directory ready: ${this.cacheDir}`);
      
      // Load existing cache entries from disk
      await this.loadExistingCache();
    } catch (error) {
      this.logger.error('Failed to initialize asset cache directory:', error);
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    // Persist cache metadata if needed
    this.logger.log(`AssetCache shutting down. Hits: ${this.hits}, Misses: ${this.misses}`);
  }

  /**
   * Download and cache an asset
   * Returns cached version if already exists
   */
  async downloadAsset(
    url: string,
    options: AssetDownloadOptions = {}
  ): Promise<AssetDownloadResult> {
    const startTime = Date.now();
    const timeout = options.timeout || this.defaultTimeout;
    const retries = options.retries || this.defaultRetries;

    // Check cache first
    const cached = this.cache.get(url);
    if (cached && fs.existsSync(cached.localPath)) {
      this.hits++;
      cached.lastAccessedAt = Date.now();
      cached.accessCount++;
      
      return {
        url,
        localPath: cached.localPath,
        size: cached.size,
        contentType: cached.contentType,
        fromCache: true,
        downloadTimeMs: Date.now() - startTime,
      };
    }

    this.misses++;

    // Download with retry logic
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const result = await this.performDownload(url, timeout, options);
        return {
          ...result,
          downloadTimeMs: Date.now() - startTime,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        this.logger.warn(`Download attempt ${attempt}/${retries} failed for ${url}: ${lastError.message}`);
        
        if (attempt < retries) {
          // Exponential backoff: 1s, 2s, 4s
          const delay = Math.pow(2, attempt - 1) * 1000;
          await this.sleep(delay);
        }
      }
    }

    throw new Error(`Failed to download asset after ${retries} attempts: ${lastError?.message}`);
  }

  /**
   * Download multiple assets in parallel
   */
  async downloadAssets(
    urls: string[],
    options: AssetDownloadOptions = {}
  ): Promise<AssetDownloadResult[]> {
    const results = await Promise.allSettled(
      urls.map(url => this.downloadAsset(url, options))
    );

    const successful: AssetDownloadResult[] = [];
    const failed: { url: string; error: string }[] = [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        successful.push(result.value);
      } else {
        failed.push({ url: urls[index], error: result.reason?.message || 'Unknown error' });
      }
    });

    if (failed.length > 0) {
      this.logger.warn(`Failed to download ${failed.length} assets:`, failed);
    }

    return successful;
  }

  /**
   * Preload assets for a render job
   * Downloads images and audio files before rendering starts
   * Skipped when asset caching is disabled (remote URLs will be used directly)
   */
  async preloadAssets(
    listing: any,
    options: { images?: string[]; audio?: string[] } = {}
  ): Promise<{ images: AssetDownloadResult[]; audio: AssetDownloadResult[] }> {
    // Skip preloading when caching is disabled
    if (!this.enabled) {
      this.logger.log('Asset caching disabled, skipping preload (remote URLs will be used)');
      return { images: [], audio: [] };
    }

    const startTime = Date.now();

    // Collect all asset URLs
    const imageUrls: string[] = [];
    const audioUrls: string[] = [];

    // Add images from listing
    if (options.images) {
      imageUrls.push(...options.images.filter((url): url is string => typeof url === 'string' && url.length > 0));
    } else if (listing.images && Array.isArray(listing.images)) {
      imageUrls.push(...listing.images.filter((url): url is string => typeof url === 'string' && url.length > 0));
    }

    // Add avatar video if present
    if (listing.avatarConfig?.videoUrl) {
      imageUrls.push(listing.avatarConfig.videoUrl);
    }

    // Add audio if present
    if (options.audio) {
      audioUrls.push(...options.audio.filter((url): url is string => typeof url === 'string' && url.length > 0));
    }

    this.logger.log(`Preloading ${imageUrls.length} images and ${audioUrls.length} audio files...`);

    // Download in parallel with different options for images vs audio
    const [imageResults, audioResults] = await Promise.all([
      this.downloadAssets(imageUrls, {
        timeout: 30000,
        retries: 3,
        maxSize: 50 * 1024 * 1024, // 50MB for images
      }),
      this.downloadAssets(audioUrls, {
        timeout: 60000,
        retries: 3,
        maxSize: 100 * 1024 * 1024, // 100MB for audio
      }),
    ]);

    const totalTime = Date.now() - startTime;
    const totalSize = [...imageResults, ...audioResults].reduce((sum, r) => sum + r.size, 0);
    
    this.logger.log(
      `Preloaded ${imageResults.length} images and ${audioResults.length} audio files ` +
      `(${Math.round(totalSize / 1024 / 1024 * 100) / 100}MB) in ${totalTime}ms`
    );

    return {
      images: imageResults,
      audio: audioResults,
    };
  }

  /**
   * Get cached asset path if exists
   * Returns null if caching is disabled (to use remote URLs directly)
   */
  getCachedPath(url: string): string | null {
    // When disabled, always return null to use remote URLs
    // This avoids file:// protocol issues in Remotion's headless browser
    if (!this.enabled) {
      return null;
    }

    const cached = this.cache.get(url);
    if (cached && fs.existsSync(cached.localPath)) {
      cached.lastAccessedAt = Date.now();
      cached.accessCount++;
      return cached.localPath;
    }
    return null;
  }

  /**
   * Check if asset is cached
   */
  isCached(url: string): boolean {
    const cached = this.cache.get(url);
    return cached !== undefined && fs.existsSync(cached.localPath);
  }

  /**
   * Get cache statistics
   */
  getStats(): AssetCacheStats {
    let totalSize = 0;
    this.cache.forEach(entry => {
      totalSize += entry.size;
    });

    return {
      totalAssets: this.cache.size,
      totalSizeMB: Math.round((totalSize / 1024 / 1024) * 100) / 100,
      cacheDir: this.cacheDir,
      hits: this.hits,
      misses: this.misses,
    };
  }

  /**
   * Clear all cached assets
   */
  async clearCache(): Promise<void> {
    try {
      // Delete all files in cache directory
      const entries = await fs.promises.readdir(this.cacheDir);
      await Promise.all(
        entries.map(entry => 
          fs.promises.rm(path.join(this.cacheDir, entry), { recursive: true, force: true })
        )
      );
      
      this.cache.clear();
      this.hits = 0;
      this.misses = 0;
      
      this.logger.log('Asset cache cleared');
    } catch (error) {
      this.logger.error('Failed to clear asset cache:', error);
      throw error;
    }
  }

  /**
   * Clean up old/unused cache entries
   */
  async cleanup(maxAgeMs: number = 24 * 60 * 60 * 1000): Promise<number> {
    const now = Date.now();
    const toDelete: string[] = [];

    this.cache.forEach((entry, url) => {
      if (now - entry.lastAccessedAt > maxAgeMs) {
        toDelete.push(url);
      }
    });

    for (const url of toDelete) {
      const entry = this.cache.get(url);
      if (entry) {
        try {
          await fs.promises.unlink(entry.localPath);
        } catch {
          // Ignore errors
        }
        this.cache.delete(url);
      }
    }

    this.logger.log(`Cleaned up ${toDelete.length} old cache entries`);
    return toDelete.length;
  }

  /**
   * Perform actual download using native https module
   */
  private async performDownload(
    url: string,
    timeout: number,
    options: AssetDownloadOptions
  ): Promise<Omit<AssetDownloadResult, 'downloadTimeMs'>> {
    // Validate URL
    if (!this.isValidUrl(url)) {
      throw new Error(`Invalid URL: ${url}`);
    }

    const parsedUrl = new URL(url);
    const client = parsedUrl.protocol === 'https:' ? https : http;

    // Download with timeout using native module
    const { buffer, contentType, size } = await this.downloadWithTimeout(
      url,
      timeout,
      options.maxSize || this.maxFileSize
    );

    // Validate content type if specified
    if (options.allowedTypes && contentType) {
      const isAllowed = options.allowedTypes.some(type => 
        contentType.toLowerCase().includes(type.toLowerCase())
      );
      if (!isAllowed) {
        throw new Error(`Content type not allowed: ${contentType}`);
      }
    }

    // Generate local filename
    const hash = crypto.createHash('sha256').update(url).digest('hex').substring(0, 16);
    const extension = this.getExtensionFromContentType(contentType) || this.getExtensionFromUrl(url) || 'bin';
    const filename = `${hash}.${extension}`;
    const localPath = path.join(this.cacheDir, filename);

    // Save to disk
    await fs.promises.writeFile(localPath, buffer);

    // Create cache entry
    const entry: AssetCacheEntry = {
      url,
      localPath,
      hash,
      size,
      contentType,
      downloadedAt: Date.now(),
      lastAccessedAt: Date.now(),
      accessCount: 1,
    };

    this.cache.set(url, entry);

    return {
      url,
      localPath,
      size,
      contentType,
      fromCache: false,
    };
  }

  /**
   * Download file with timeout using native https/http module
   */
  private downloadWithTimeout(
    url: string,
    timeout: number,
    maxSize: number
  ): Promise<{ buffer: Buffer; contentType: string | null; size: number }> {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const client = parsedUrl.protocol === 'https:' ? https : http;
      
      const requestOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port,
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'GET',
        headers: {
          'User-Agent': 'DakDak-RenderService/1.0',
        },
        timeout,
      };

      const chunks: Buffer[] = [];
      let totalSize = 0;
      let contentType: string | null = null;

      const req = client.request(requestOptions, (res) => {
        // Handle redirects
        if (res.statusCode === 301 || res.statusCode === 302) {
          const redirectUrl = res.headers.location;
          if (redirectUrl) {
            // Resolve relative URLs
            const absoluteUrl = redirectUrl.startsWith('http') 
              ? redirectUrl 
              : new URL(redirectUrl, url).toString();
            this.downloadWithTimeout(absoluteUrl, timeout, maxSize)
              .then(resolve)
              .catch(reject);
            return;
          }
        }

        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}: ${res.statusMessage}`));
          return;
        }

        contentType = res.headers['content-type'] || null;

        res.on('data', (chunk: Buffer) => {
          totalSize += chunk.length;
          
          if (totalSize > maxSize) {
            req.destroy();
            reject(new Error(`File too large: exceeded ${maxSize} bytes`));
            return;
          }
          
          chunks.push(chunk);
        });

        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          resolve({ buffer, contentType, size: buffer.length });
        });

        res.on('error', (error) => {
          reject(error);
        });
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new Error(`Download timeout after ${timeout}ms`));
      });

      req.on('error', (error) => {
        reject(error);
      });

      req.end();
    });
  }

  /**
   * Load existing cache entries from disk
   */
  private async loadExistingCache(): Promise<void> {
    try {
      const entries = await fs.promises.readdir(this.cacheDir);
      
      for (const filename of entries) {
        const filePath = path.join(this.cacheDir, filename);
        const stats = await fs.promises.stat(filePath);
        
        if (stats.isFile()) {
          // We can't recover the original URL, but we can track the file
          // The URL will be re-associated on next download
          this.logger.debug(`Found existing cache file: ${filename} (${stats.size} bytes)`);
        }
      }
    } catch (error) {
      this.logger.warn('Failed to load existing cache:', error);
    }
  }

  /**
   * Validate URL
   */
  private isValidUrl(url: string): boolean {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  /**
   * Get file extension from content type
   */
  private getExtensionFromContentType(contentType: string | null): string | null {
    if (!contentType) return null;
    
    const typeMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'audio/mpeg': 'mp3',
      'audio/mp3': 'mp3',
      'audio/wav': 'wav',
      'audio/ogg': 'ogg',
      'audio/aac': 'aac',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
    };

    const mainType = contentType.split(';')[0].trim().toLowerCase();
    return typeMap[mainType] || null;
  }

  /**
   * Get file extension from URL
   */
  private getExtensionFromUrl(url: string): string | null {
    try {
      const pathname = new URL(url).pathname;
      const match = pathname.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
      return match ? match[1].toLowerCase() : null;
    } catch {
      return null;
    }
  }

  /**
   * Sleep helper
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
