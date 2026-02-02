import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { renderMedia, selectComposition } from '@remotion/renderer';
import * as path from 'path';
import * as fs from 'fs';
import { BundleCacheService } from '../cache/bundle-cache.service';
import { AssetCacheService } from '../cache/asset-cache.service';

export interface RemotionRenderOptions {
  composition: string;
  inputProps: Record<string, unknown>;
  outputPath: string;
  specs: {
    width: number;
    height: number;
    fps: number;
    durationInFrames: number;
  };
  concurrency?: number;
  envVariables?: Record<string, string>;
}

export interface RemotionResult {
  videoPath: string;
  duration: number;
  width: number;
  height: number;
}

@Injectable()
export class RemotionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemotionService.name);
  private readonly renderTimeoutMs: number;
  private readonly chromiumPath: string | undefined;
  private readonly logLevel: 'verbose' | 'info' | 'warn' | 'error';

  constructor(
    private readonly config: ConfigService,
    private readonly bundleCache: BundleCacheService,
    private readonly assetCache: AssetCacheService,
  ) {
    // Parse timeout - environment variables come as strings
    const configTimeout = this.config.get<string>('REMOTION_TIMEOUT_MS', '600000');
    this.renderTimeoutMs = parseInt(String(configTimeout), 10) || 600000; // 10 minutes default
    // Docker'da Chromium path'i kontrol et - bırak Remotion kendi browser'ını indirsin
    const envChromiumPath = this.config.get<string>('PUPPETEER_EXECUTABLE_PATH');
    this.chromiumPath = envChromiumPath && fs.existsSync(envChromiumPath) ? envChromiumPath : undefined;
    this.logLevel = this.config.get<'verbose' | 'info' | 'warn' | 'error'>('REMOTION_LOG_LEVEL', 'warn');
    this.logger.log(`Remotion timeout: ${this.renderTimeoutMs}ms, Chromium: ${this.chromiumPath || 'auto-detect'}`);
  }

  /**
   * Initialize services on module init
   */
  async onModuleInit(): Promise<void> {
    // Bundle cache service handles its own initialization
    this.logger.log('RemotionService initialized');
  }

  /**
   * Cleanup on module destroy
   */
  async onModuleDestroy(): Promise<void> {
    this.logger.log('RemotionService shutting down');
  }

  /**
   * Check if bundle is ready (for health checks)
   */
  isBundleReady(): boolean {
    const stats = this.bundleCache.getStats();
    return stats.isReady;
  }

  /**
   * Check if bundling is in progress (for health checks)
   */
  isBundlingInProgress(): boolean {
    const stats = this.bundleCache.getStats();
    return stats.isBundling;
  }

  /**
   * Preload assets for rendering
   */
  async preloadAssets(listing: any, images?: string[]): Promise<void> {
    const startTime = Date.now();
    
    try {
      await this.assetCache.preloadAssets(listing, { images });
      const duration = Date.now() - startTime;
      this.logger.log(`Asset preloading completed in ${duration}ms`);
    } catch (error) {
      // Log but don't fail - render can proceed with remote URLs
      this.logger.warn('Asset preloading failed, will use remote URLs:', error);
    }
  }

  /**
   * Get cached asset path or return original URL
   */
  getAssetPath(url: string): string {
    const cachedPath = this.assetCache.getCachedPath(url);
    return cachedPath || url;
  }

  /**
   * Render a Remotion composition to video
   */
  async renderVideo(options: RemotionRenderOptions): Promise<RemotionResult> {
    this.logger.log(
      `Rendering Remotion composition: ${options.composition} ` +
      `(${options.specs.width}x${options.specs.height}, ${options.specs.durationInFrames} frames)`
    );

    const startTime = Date.now();

    // Ensure bundle exists using cache service
    const bundleLocation = await this.bundleCache.ensureBundle();

    const outputDir = path.dirname(options.outputPath);
    await fs.promises.mkdir(outputDir, { recursive: true });

    // Transform input props to use cached asset paths
    const inputProps = this.transformAssetPaths(options.inputProps);

    try {
      // Use selectComposition to properly get composition with custom specs
      this.logger.log(`Selecting composition: ${options.composition}`);
      const composition = await selectComposition({
        serveUrl: bundleLocation,
        id: options.composition,
        inputProps: {
          ...inputProps,
          width: options.specs.width,
          height: options.specs.height,
          fps: options.specs.fps,
          durationInSeconds: options.specs.durationInFrames / options.specs.fps,
        },
        browserExecutable: this.chromiumPath || undefined,
        timeoutInMilliseconds: 30000, // 30 seconds for composition selection
      });

      // Override composition specs with our custom values
      const compositionWithSpecs = {
        ...composition,
        width: options.specs.width,
        height: options.specs.height,
        fps: options.specs.fps,
        durationInFrames: options.specs.durationInFrames,
      };

      this.logger.log(`Composition selected, starting render...`);

      // Remotion renderMedia - now with proper composition object
      await renderMedia({
        composition: compositionWithSpecs,
        serveUrl: bundleLocation,
        codec: 'h264',
        audioCodec: 'aac',
        outputLocation: options.outputPath,
        inputProps: {
          ...inputProps,
          width: options.specs.width,
          height: options.specs.height,
          fps: options.specs.fps,
          durationInSeconds: options.specs.durationInFrames / options.specs.fps,
        },
        logLevel: this.logLevel,
        concurrency: options.concurrency || 2,
        envVariables: options.envVariables,
        timeoutInMilliseconds: this.renderTimeoutMs, // Prevent indefinite hangs
        browserExecutable: this.chromiumPath || undefined,
        onProgress: (progress) => {
          if (progress.progress !== undefined) {
            this.logger.debug(`Render progress: ${(progress.progress * 100).toFixed(1)}%`);
          }
        },
      });

      const renderTime = Date.now() - startTime;
      this.logger.log(`Remotion render complete in ${renderTime}ms: ${options.outputPath}`);

      return {
        videoPath: options.outputPath,
        duration: options.specs.durationInFrames / options.specs.fps,
        width: options.specs.width,
        height: options.specs.height,
      };
    } catch (error) {
      this.logger.error(`Remotion render failed:`, error);
      throw error;
    }
  }

  /**
   * Transform asset URLs in input props to local cached paths
   */
  private transformAssetPaths(inputProps: Record<string, unknown>): Record<string, unknown> {
    const transformed = { ...inputProps };

    // Transform images array
    if (Array.isArray(transformed.images)) {
      transformed.images = transformed.images.map((img: unknown) => {
        if (typeof img === 'string') {
          return this.getAssetPath(img);
        }
        return img;
      });
    }

    // Transform avatar video URL
    if (transformed.avatarConfig && typeof transformed.avatarConfig === 'object') {
      const avatarConfig = transformed.avatarConfig as Record<string, unknown>;
      if (typeof avatarConfig.videoPath === 'string') {
        avatarConfig.videoPath = this.getAssetPath(avatarConfig.videoPath);
      }
    }

    return transformed;
  }

  /**
   * Get bundle cache statistics
   */
  getBundleStats() {
    return this.bundleCache.getStats();
  }

  /**
   * Get asset cache statistics
   */
  getAssetStats() {
    return this.assetCache.getStats();
  }
}
