/**
 * Health Monitor for Job Processing System
 * Monitors system health and triggers alerts
 */

import { jobMetricsCollector, createJobLogger } from './job-metrics';

const logger = createJobLogger('HealthMonitor');

export interface HealthCheckResult {
  isHealthy: boolean;
  checks: Array<{
    name: string;
    status: 'pass' | 'fail' | 'warn';
    message: string;
    value?: unknown;
  }>;
  timestamp: string;
  recommendations: string[];
}

export interface HealthThresholds {
  maxFailureRate: number; // Percentage
  maxAverageGenerationTime: number; // Milliseconds
  maxActiveJobs: number;
  minSuccessRate: number; // Percentage
  maxConsecutiveFailures: number;
}

export const DEFAULT_HEALTH_THRESHOLDS: HealthThresholds = {
  maxFailureRate: 20, // 20% failure rate
  maxAverageGenerationTime: 120000, // 2 minutes
  maxActiveJobs: 50,
  minSuccessRate: 80, // 80% success rate
  maxConsecutiveFailures: 5,
};

export class HealthMonitor {
  private consecutiveFailures = 0;
  private lastHealthCheck?: Date;
  private alertHistory: Array<{ timestamp: Date; message: string; level: 'info' | 'warn' | 'error' }> = [];

  constructor(
    private readonly thresholds: HealthThresholds = DEFAULT_HEALTH_THRESHOLDS
  ) {}

  /**
   * Perform comprehensive health check
   */
  async performHealthCheck(): Promise<HealthCheckResult> {
    const metrics = jobMetricsCollector.calculateMetrics();
    const checks: HealthCheckResult['checks'] = [];
    const recommendations: string[] = [];

    // Check 1: Success Rate
    const successRateCheck = this.checkSuccessRate(metrics.successRate, metrics.totalJobs);
    checks.push(successRateCheck);
    if (successRateCheck.status === 'fail') {
      recommendations.push('Investigate failure patterns and common error types');
      recommendations.push('Check external service availability (TTS, storage)');
    }

    // Check 2: Average Generation Time
    const performanceCheck = this.checkPerformance(metrics.averageGenerationTimeMs);
    checks.push(performanceCheck);
    if (performanceCheck.status === 'fail') {
      recommendations.push('Optimize video rendering pipeline');
      recommendations.push('Check for resource bottlenecks (CPU, memory, disk I/O)');
      recommendations.push('Consider scaling rendering service');
    }

    // Check 3: Active Jobs Count
    const activeJobsCheck = this.checkActiveJobs(metrics.activeJobs);
    checks.push(activeJobsCheck);
    if (activeJobsCheck.status === 'warn') {
      recommendations.push('Monitor queue depth and processing capacity');
    }

    // Check 4: Consecutive Failures
    const consecutiveFailuresCheck = this.checkConsecutiveFailures();
    checks.push(consecutiveFailuresCheck);
    if (consecutiveFailuresCheck.status === 'fail') {
      recommendations.push('Investigate systemic issues immediately');
      recommendations.push('Check for service-wide problems (network, API keys, configuration)');
    }

    // Check 5: Error Distribution
    const errorDistributionCheck = this.checkErrorDistribution(metrics);
    checks.push(errorDistributionCheck);

    // Check 6: Top Errors
    const topErrorsCheck = this.checkTopErrors();
    checks.push(topErrorsCheck);

    const isHealthy = checks.every(c => c.status !== 'fail');
    const hasWarnings = checks.some(c => c.status === 'warn');

    if (!isHealthy) {
      this.alert('Health check failed - system unhealthy', 'error');
    } else if (hasWarnings) {
      this.alert('Health check passed with warnings', 'warn');
    }

    this.lastHealthCheck = new Date();

    return {
      isHealthy,
      checks,
      timestamp: new Date().toISOString(),
      recommendations,
    };
  }

  /**
   * Check if success rate meets threshold.
   * When totalJobs === 0 (no jobs in window), treat as pass with N/A message.
   */
  private checkSuccessRate(successRate: number, totalJobs: number): HealthCheckResult['checks'][number] {
    if (totalJobs === 0) {
      return {
        name: 'Success Rate',
        status: 'pass',
        message: 'Success rate: N/A (no jobs in window)',
        value: successRate,
      };
    }

    const pass = successRate >= this.thresholds.minSuccessRate;
    const warn = successRate >= this.thresholds.minSuccessRate - 10;

    return {
      name: 'Success Rate',
      status: pass ? 'pass' : warn ? 'warn' : 'fail',
      message: `Success rate: ${successRate.toFixed(2)}% (threshold: ${this.thresholds.minSuccessRate}%)`,
      value: successRate,
    };
  }

  /**
   * Check if average generation time is acceptable
   */
  private checkPerformance(avgTimeMs: number): HealthCheckResult['checks'][number] {
    const pass = avgTimeMs <= this.thresholds.maxAverageGenerationTime;
    const warn = avgTimeMs <= this.thresholds.maxAverageGenerationTime * 1.5;

    return {
      name: 'Performance',
      status: pass ? 'pass' : warn ? 'warn' : 'fail',
      message: `Average generation time: ${(avgTimeMs / 1000).toFixed(2)}s (threshold: ${(this.thresholds.maxAverageGenerationTime / 1000).toFixed(2)}s)`,
      value: avgTimeMs,
    };
  }

  /**
   * Check if active jobs count is manageable
   */
  private checkActiveJobs(activeJobs: number): HealthCheckResult['checks'][number] {
    const pass = activeJobs < this.thresholds.maxActiveJobs * 0.8;
    const warn = activeJobs < this.thresholds.maxActiveJobs;

    return {
      name: 'Active Jobs',
      status: pass ? 'pass' : warn ? 'warn' : 'fail',
      message: `Active jobs: ${activeJobs} (threshold: ${this.thresholds.maxActiveJobs})`,
      value: activeJobs,
    };
  }

  /**
   * Check consecutive failure count
   */
  private checkConsecutiveFailures(): HealthCheckResult['checks'][number] {
    const pass = this.consecutiveFailures === 0;
    const warn = this.consecutiveFailures < this.thresholds.maxConsecutiveFailures;

    return {
      name: 'Consecutive Failures',
      status: pass ? 'pass' : warn ? 'warn' : 'fail',
      message: `Consecutive failures: ${this.consecutiveFailures} (threshold: ${this.thresholds.maxConsecutiveFailures})`,
      value: this.consecutiveFailures,
    };
  }

  /**
   * Check error distribution
   */
  private checkErrorDistribution(metrics: ReturnType<typeof jobMetricsCollector.calculateMetrics>): HealthCheckResult['checks'][number] {
    const totalErrors = Object.values(metrics.errorsByType).reduce((sum, count) => sum + count, 0);
    const dominantErrorType = Object.entries(metrics.errorsByType)
      .sort(([, a], [, b]) => b - a)[0];

    const hasErrorImbalance = dominantErrorType && dominantErrorType[1] > totalErrors * 0.5;

    return {
      name: 'Error Distribution',
      status: hasErrorImbalance ? 'warn' : 'pass',
      message: hasErrorImbalance
        ? `Dominant error type: ${dominantErrorType[0]} (${dominantErrorType[1]} occurrences)`
        : `Errors well-distributed across ${Object.keys(metrics.errorsByType).length} types`,
      value: metrics.errorsByType,
    };
  }

  /**
   * Check top errors
   */
  private checkTopErrors(): HealthCheckResult['checks'][number] {
    const topErrors = jobMetricsCollector.getTopErrors(5);

    return {
      name: 'Top Errors',
      status: topErrors.length === 0 ? 'pass' : 'warn',
      message: topErrors.length > 0
        ? `Top error: ${topErrors[0].error} (${topErrors[0].count} occurrences)`
        : 'No errors recorded',
      value: topErrors,
    };
  }

  /**
   * Record a job failure
   */
  recordFailure(): void {
    this.consecutiveFailures++;
    this.alert(`Job failed (consecutive failures: ${this.consecutiveFailures})`, 'warn');

    if (this.consecutiveFailures >= this.thresholds.maxConsecutiveFailures) {
      this.alert(
        `Threshold exceeded: ${this.consecutiveFailures} consecutive failures`,
        'error'
      );
    }
  }

  /**
   * Record a job success
   */
  recordSuccess(): void {
    if (this.consecutiveFailures > 0) {
      logger.info(`Resetting consecutive failures count (was ${this.consecutiveFailures})`);
    }
    this.consecutiveFailures = 0;
  }

  /**
   * Get health status summary
   */
  getHealthSummary(): string {
    const metrics = jobMetricsCollector.calculateMetrics();

    return [
      `Total Jobs: ${metrics.totalJobs}`,
      `Success Rate: ${metrics.successRate.toFixed(2)}%`,
      `Avg Generation Time: ${(metrics.averageGenerationTimeMs / 1000).toFixed(2)}s`,
      `Active Jobs: ${metrics.activeJobs}`,
      `Consecutive Failures: ${this.consecutiveFailures}`,
      `Last Health Check: ${this.lastHealthCheck?.toISOString() || 'Never'}`,
    ].join(' | ');
  }

  /**
   * Get recent alerts
   */
  getRecentAlerts(limit: number = 10): Array<{ timestamp: Date; message: string; level: 'info' | 'warn' | 'error' }> {
    return this.alertHistory
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Alert with message
   */
  private alert(message: string, level: 'info' | 'warn' | 'error'): void {
    const alert = { timestamp: new Date(), message, level };
    this.alertHistory.push(alert);

    // Keep only last 100 alerts
    if (this.alertHistory.length > 100) {
      this.alertHistory = this.alertHistory.slice(-100);
    }

    switch (level) {
      case 'error':
        logger.error(message);
        break;
      case 'warn':
        logger.warn(message);
        break;
      case 'info':
        logger.info(message);
        break;
    }
  }

  /**
   * Reset health monitor state
   */
  reset(): void {
    this.consecutiveFailures = 0;
    this.lastHealthCheck = undefined;
    this.alertHistory = [];
    logger.info('Health monitor reset');
  }
}

/**
 * Global health monitor instance
 */
export const healthMonitor = new HealthMonitor();

/**
 * Periodic health check scheduler
 */
export class HealthCheckScheduler {
  private intervalId?: NodeJS.Timeout;

  constructor(
    private readonly monitor: HealthMonitor = healthMonitor,
    private readonly intervalMs: number = 5 * 60 * 1000 // 5 minutes
  ) {}

  /**
   * Start periodic health checks
   */
  start(): void {
    if (this.intervalId) {
      logger.warn('Health check scheduler already running');
      return;
    }

    logger.info(`Starting health check scheduler (interval: ${this.intervalMs}ms)`);

    this.intervalId = setInterval(async () => {
      try {
        const result = await this.monitor.performHealthCheck();

        if (!result.isHealthy) {
          logger.error(`Health check failed:`, {
            checks: result.checks,
            recommendations: result.recommendations,
          });
        } else if (result.checks.some(c => c.status === 'warn')) {
          logger.warn(`Health check warnings:`, {
            checks: result.checks.filter(c => c.status === 'warn'),
            recommendations: result.recommendations,
          });
        } else {
          logger.debug('Health check passed');
        }
      } catch (error) {
        logger.error('Health check error:', error);
      }
    }, this.intervalMs);

    // Run immediate health check
    this.monitor.performHealthCheck().catch(error => {
      logger.error('Initial health check failed:', error);
    });
  }

  /**
   * Stop periodic health checks
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
      logger.info('Health check scheduler stopped');
    }
  }

  /**
   * Check if scheduler is running
   */
  isRunning(): boolean {
    return this.intervalId !== undefined;
  }
}

/**
 * Global health check scheduler instance
 */
export const healthCheckScheduler = new HealthCheckScheduler();
