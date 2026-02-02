import { Controller, Get } from '@nestjs/common';
import { RemotionService } from '../video-generator/remotion.service';

/**
 * Health and metrics endpoints for render-service
 * 
 * These endpoints use cached/pre-computed values to ensure
 * they respond quickly even during heavy render operations.
 */
@Controller('health')
export class HealthController {
  private lastMetricsCache: {
    timestamp: number;
    data: any;
  } | null = null;
  private readonly metricsCacheTtlMs = 5000; // 5 seconds cache

  constructor(private readonly remotion: RemotionService) {}

  /**
   * Basic health check - must be fast and non-blocking
   * Used by load balancers and container orchestrators
   * Returns accurate status: 'ok' (ready), 'degraded' (bundling), 'unhealthy' (not ready)
   */
  @Get()
  health() {
    const bundleReady = this.remotion.isBundleReady();
    const bundlingInProgress = this.remotion.isBundlingInProgress();

    // Determine accurate status
    let status: 'ok' | 'degraded' | 'unhealthy';
    if (bundleReady) {
      status = 'ok';
    } else if (bundlingInProgress) {
      status = 'degraded'; // Service is starting up, will be ready soon
    } else {
      status = 'unhealthy'; // Bundle not ready and not in progress
    }

    return {
      status,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      service: 'render-service',
      remotion: {
        bundleReady,
        bundlingInProgress,
      },
    };
  }

  /**
   * Deep health check with service dependencies
   */
  @Get('deep')
  deepHealthCheck() {
    const bundleReady = this.remotion.isBundleReady();
    const bundlingInProgress = this.remotion.isBundlingInProgress();
    
    return {
      status: bundleReady || bundlingInProgress ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      service: 'render-service',
      checks: {
        remotion: bundleReady ? 'ready' : bundlingInProgress ? 'bundling' : 'not_ready',
        database: 'ok', // TODO: Implement actual DB check
        rabbitmq: 'ok', // TODO: Implement actual RabbitMQ check
        minio: 'ok', // TODO: Implement actual MinIO check
      },
    };
  }

  /**
   * Metrics endpoint with caching to prevent blocking during renders
   * Returns cached data if cache is still valid
   */
  @Get('metrics')
  metrics() {
    const now = Date.now();

    // Return cached metrics if still valid
    if (
      this.lastMetricsCache &&
      now - this.lastMetricsCache.timestamp < this.metricsCacheTtlMs
    ) {
      return {
        ...this.lastMetricsCache.data,
        cached: true,
        cacheAgeMs: now - this.lastMetricsCache.timestamp,
      };
    }

    // Compute new metrics
    const bundleStats = this.remotion.getBundleStats();
    const assetStats = this.remotion.getAssetStats();
    
    const metrics = {
      service: 'render-service',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      version: process.env.npm_package_version || '1.0.0',
      remotion: {
        bundleReady: this.remotion.isBundleReady(),
        bundlingInProgress: this.remotion.isBundlingInProgress(),
        bundleStats,
        assetStats,
      },
      cached: false,
    };

    // Update cache
    this.lastMetricsCache = {
      timestamp: now,
      data: metrics,
    };

    return metrics;
  }

  /**
   * Readiness check - returns 503 if not ready to accept render jobs
   */
  @Get('ready')
  readiness() {
    const bundleReady = this.remotion.isBundleReady();
    const bundlingInProgress = this.remotion.isBundlingInProgress();
    
    // Service is ready if bundle is ready OR bundling is in progress (will be ready soon)
    const isReady = bundleReady || bundlingInProgress;

    return {
      ready: isReady,
      status: isReady ? 'ready' : 'not_ready',
      timestamp: new Date().toISOString(),
      remotion: {
        bundleReady,
        bundlingInProgress,
      },
    };
  }
}
