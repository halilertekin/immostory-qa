import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { bundle } from '@remotion/bundler';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import * as crypto from 'crypto';

// Extend webpack config type to include cache
interface WebpackConfig {
  [key: string]: any;
}

export interface BundleCacheEntry {
  location: string;
  hash: string;
  createdAt: number;
  lastAccessedAt: number;
  accessCount: number;
}

export interface BundleCacheStats {
  isReady: boolean;
  isBundling: boolean;
  location: string | null;
  hash: string | null;
  createdAt: number | null;
  lastAccessedAt: number | null;
  accessCount: number;
  bundleSizeMB: number | null;
}

/**
 * Bundle Caching Service for Remotion
 * 
 * Caches the bundled Remotion project in memory to avoid rebuilding
 * on every render request. Includes:
 * - File hash-based invalidation
 * - TTL-based cache expiration
 * - Access tracking for metrics
 */
@Injectable()
export class BundleCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BundleCacheService.name);
  private cache: BundleCacheEntry | null = null;
  private bundlePromise: Promise<void> | null = null;
  private isBundling = false;
  private readonly remotionProjectPath: string;
  private readonly ttlMs: number;
  private readonly enableCache: boolean;
  private readonly preBundleOnStartup: boolean;

  constructor(private readonly config: ConfigService) {
    this.remotionProjectPath = path.join(process.cwd(), 'remotion');
    
    // Parse TTL from config (default: 1 hour)
    const ttlConfig = this.config.get<string>('BUNDLE_CACHE_TTL_MS', '3600000');
    this.ttlMs = parseInt(String(ttlConfig), 10) || 3600000;
    
    // Enable/disable caching
    this.enableCache = this.config.get<string>('BUNDLE_CACHE_ENABLED') !== 'false';
    
    // Pre-bundle on startup
    this.preBundleOnStartup = this.config.get<string>('BUNDLE_PREBUNDLE_ON_STARTUP') !== 'false';
    
    this.logger.log(`BundleCache initialized (enabled: ${this.enableCache}, TTL: ${this.ttlMs}ms)`);
  }

  async onModuleInit(): Promise<void> {
    if (!this.enableCache) {
      this.logger.log('Bundle caching is disabled');
      return;
    }

    if (this.preBundleOnStartup) {
      this.logger.log('Pre-bundling Remotion project on startup...');
      try {
        await this.ensureBundle();
        this.logger.log('Bundle cache ready on startup');
      } catch (error) {
        this.logger.error('Failed to pre-bundle on startup:', error);
        // Don't throw - allow service to start, bundling will happen on first render
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.clearCache();
  }

  /**
   * Get the cached bundle location
   * Returns null if no valid cache exists
   */
  getBundleLocation(): string | null {
    if (!this.enableCache || !this.cache) {
      return null;
    }

    // Check TTL
    if (this.isExpired()) {
      this.logger.log('Bundle cache expired, will rebuild');
      return null;
    }

    // Update access stats
    this.cache.lastAccessedAt = Date.now();
    this.cache.accessCount++;

    return this.cache.location;
  }

  /**
   * Ensure a valid bundle exists
   * Creates new bundle if cache is invalid or expired
   */
  async ensureBundle(): Promise<string> {
    // Check existing cache
    const existingLocation = this.getBundleLocation();
    if (existingLocation && fs.existsSync(existingLocation)) {
      this.logger.debug('Using cached bundle');
      return existingLocation;
    }

    // Check if bundling is already in progress
    if (this.bundlePromise) {
      this.logger.log('Waiting for existing bundling process...');
      await this.bundlePromise;
      
      if (this.cache) {
        return this.cache.location;
      }
      throw new Error('Bundling completed but no cache available');
    }

    // Start new bundling process
    this.bundlePromise = this.createBundle();
    try {
      await this.bundlePromise;
      
      if (!this.cache) {
        throw new Error('Bundle creation failed - no cache created');
      }
      
      return this.cache.location;
    } finally {
      this.bundlePromise = null;
    }
  }

  /**
   * Force rebuild of the bundle cache
   */
  async rebuildCache(): Promise<string> {
    this.logger.log('Force rebuilding bundle cache...');
    await this.clearCache();
    return this.ensureBundle();
  }

  /**
   * Clear the bundle cache
   */
  async clearCache(): Promise<void> {
    if (this.cache) {
      try {
        const tempDir = path.dirname(this.cache.location);
        await fs.promises.rm(tempDir, { recursive: true, force: true });
        this.logger.log(`Cleaned up bundle cache: ${tempDir}`);
      } catch (error) {
        this.logger.warn('Failed to cleanup bundle cache:', error);
      }
      this.cache = null;
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): BundleCacheStats {
    if (!this.cache) {
      return {
        isReady: false,
        isBundling: this.isBundling,
        location: null,
        hash: null,
        createdAt: null,
        lastAccessedAt: null,
        accessCount: 0,
        bundleSizeMB: null,
      };
    }

    let bundleSizeMB: number | null = null;
    try {
      const stats = fs.statSync(this.cache.location);
      bundleSizeMB = Math.round((stats.size / 1024 / 1024) * 100) / 100;
    } catch {
      // Ignore errors
    }

    return {
      isReady: !this.isExpired(),
      isBundling: this.isBundling,
      location: this.cache.location,
      hash: this.cache.hash,
      createdAt: this.cache.createdAt,
      lastAccessedAt: this.cache.lastAccessedAt,
      accessCount: this.cache.accessCount,
      bundleSizeMB,
    };
  }

  /**
   * Check if cache is expired
   */
  private isExpired(): boolean {
    if (!this.cache) return true;
    
    const age = Date.now() - this.cache.createdAt;
    return age > this.ttlMs;
  }

  /**
   * Create a new bundle
   */
  private async createBundle(): Promise<void> {
    this.isBundling = true;
    const startTime = Date.now();

    try {
      // Calculate hash of source files for cache invalidation
      const sourceHash = await this.calculateSourceHash();
      
      // Check if we can reuse existing bundle with same hash
      if (this.cache && this.cache.hash === sourceHash && fs.existsSync(this.cache.location)) {
        this.logger.log('Source files unchanged, reusing existing bundle');
        this.cache.lastAccessedAt = Date.now();
        this.isBundling = false;
        return;
      }

      // Clean up old cache if exists
      if (this.cache) {
        await this.clearCache();
      }

      // Create new bundle
      const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'remotion-bundle-'));
      const bundleLocation = path.join(tempDir, 'public');

      this.logger.log('Bundling Remotion project...');
      
      await bundle({
        entryPoint: path.join(this.remotionProjectPath, 'index.tsx'),
        outDir: bundleLocation,
        webpackOverride: (config: WebpackConfig) => {
          // Configure webpack cache to use tmp directory to avoid permission issues
          // Disable webpack persistent cache to prevent EACCES errors in node_modules/.cache
          const webpackCacheDir = process.env.WEBPACK_CACHE_DIR || '/tmp/webpack-cache';
          this.logger.log(`Using webpack cache directory: ${webpackCacheDir}`);

          return {
            ...config,
            externals: ['@remotion/renderer'],
            // Disable webpack persistent cache - use memory cache only
            cache: false,
          } as WebpackConfig;
        },
      });

      const bundleTime = Date.now() - startTime;
      
      // Create cache entry
      this.cache = {
        location: bundleLocation,
        hash: sourceHash,
        createdAt: Date.now(),
        lastAccessedAt: Date.now(),
        accessCount: 1,
      };

      this.logger.log(`Bundle created in ${bundleTime}ms: ${bundleLocation}`);
    } catch (error) {
      this.logger.error('Failed to create bundle:', error);
      throw error;
    } finally {
      this.isBundling = false;
    }
  }

  /**
   * Calculate hash of Remotion source files
   * Used for cache invalidation detection
   */
  private async calculateSourceHash(): Promise<string> {
    const hash = crypto.createHash('sha256');
    
    try {
      // Get all TypeScript/TSX files in remotion directory
      const files = await this.getSourceFiles(this.remotionProjectPath);
      
      // Sort for consistent hashing
      files.sort();
      
      for (const file of files) {
        const content = await fs.promises.readFile(file);
        hash.update(content);
      }
      
      // Also hash package.json for dependency changes
      const packageJsonPath = path.join(process.cwd(), 'package.json');
      if (fs.existsSync(packageJsonPath)) {
        const packageContent = await fs.promises.readFile(packageJsonPath);
        hash.update(packageContent);
      }
    } catch (error) {
      this.logger.warn('Failed to calculate source hash:', error);
      // Return timestamp as fallback (forces rebuild)
      return Date.now().toString();
    }
    
    return hash.digest('hex').substring(0, 16);
  }

  /**
   * Get all source files recursively
   */
  private async getSourceFiles(dir: string): Promise<string[]> {
    const files: string[] = [];
    
    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        
        if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'dist') {
          const subFiles = await this.getSourceFiles(fullPath);
          files.push(...subFiles);
        } else if (entry.isFile() && /\.(tsx?|jsx?|css|json)$/.test(entry.name)) {
          files.push(fullPath);
        }
      }
    } catch (error) {
      this.logger.warn(`Failed to read directory ${dir}:`, error);
    }
    
    return files;
  }
}
