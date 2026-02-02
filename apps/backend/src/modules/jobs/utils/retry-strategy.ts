/**
 * Retry Strategy with Exponential Backoff
 * Implements intelligent retry logic for transient failures
 */

export interface RetryOptions {
  maxAttempts: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  retryableErrors: string[];
}

export interface RetryResult {
  shouldRetry: boolean;
  attempt: number;
  delayMs: number;
  reason: string;
}

export const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxAttempts: 5,
  initialDelayMs: 1000, // 1 second
  maxDelayMs: 60000, // 1 minute
  backoffMultiplier: 2,
  retryableErrors: [
    'ETIMEDOUT',
    'ECONNRESET',
    'ECONNREFUSED',
    'ENOTFOUND',
    'EAI_AGAIN',
    'timeout',
    'network',
    'temporary',
    'rate limit',
    'too many requests',
    'service unavailable',
    'gateway timeout',
    'bad gateway',
  ],
};

/**
 * Calculate retry delay with exponential backoff and jitter
 */
export function calculateRetryDelay(
  attempt: number,
  options: RetryOptions = DEFAULT_RETRY_OPTIONS
): number {
  const exponentialDelay = Math.min(
    options.initialDelayMs * Math.pow(options.backoffMultiplier, attempt - 1),
    options.maxDelayMs
  );

  // Add jitter to prevent thundering herd (±25%)
  const jitter = 0.25 * exponentialDelay * (Math.random() * 2 - 1);

  return Math.max(0, exponentialDelay + jitter);
}

/**
 * Check if error is retryable based on error message/type
 */
export function isRetryableError(
  error: Error | string,
  options: RetryOptions = DEFAULT_RETRY_OPTIONS
): boolean {
  const errorMessage = typeof error === 'string' ? error.toLowerCase() : error.message.toLowerCase();

  return options.retryableErrors.some(retryableError =>
    errorMessage.includes(retryableError.toLowerCase())
  );
}

/**
 * Determine if operation should be retried
 */
export function shouldRetry(
  attempt: number,
  error: Error | string,
  options: RetryOptions = DEFAULT_RETRY_OPTIONS
): RetryResult {
  const shouldRetryAttempt = attempt < options.maxAttempts;
  const isRetryable = isRetryableError(error, options);
  const canRetry = shouldRetryAttempt && isRetryable;

  return {
    shouldRetry: canRetry,
    attempt: attempt + 1,
    delayMs: canRetry ? calculateRetryDelay(attempt + 1, options) : 0,
    reason: isRetryable ? 'Retryable error' : 'Non-retryable error',
  };
}

/**
 * Execute function with retry logic
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  const mergedOptions = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: Error | undefined;

  for (let attempt = 1; attempt <= mergedOptions.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      const result = shouldRetry(attempt, lastError, mergedOptions);

      if (!result.shouldRetry) {
        throw lastError;
      }

      console.warn(
        `Attempt ${attempt}/${mergedOptions.maxAttempts} failed: ${lastError.message}. ` +
        `Retrying in ${result.delayMs}ms... (${result.reason})`
      );

      await sleep(result.delayMs);
    }
  }

  throw lastError;
}

/**
 * Sleep utility for retry delays
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Circuit breaker state
 */
export enum CircuitState {
  CLOSED = 'closed', // Normal operation
  OPEN = 'open', // Failing, reject requests
  HALF_OPEN = 'half_open', // Testing if service recovered
}

/**
 * Circuit breaker for preventing cascading failures
 */
export class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount = 0;
  private lastFailureTime?: number;
  private successCount = 0;

  constructor(
    private readonly threshold: number = 5, // Open after N failures
    private readonly resetTimeoutMs: number = 60000, // Try recovery after 1 minute
    private readonly halfOpenMaxAttempts: number = 3 // Attempts in half-open state
  ) {}

  /**
   * Execute operation with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.OPEN) {
      if (this.shouldAttemptReset()) {
        this.state = CircuitState.HALF_OPEN;
        this.successCount = 0;
        console.log('[CircuitBreaker] Transitioning to HALF_OPEN');
      } else {
        throw new Error('Circuit breaker is OPEN - service unavailable');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;
      if (this.successCount >= this.halfOpenMaxAttempts) {
        this.state = CircuitState.CLOSED;
        this.failureCount = 0;
        console.log('[CircuitBreaker] Transitioning to CLOSED - service recovered');
      }
    } else {
      this.failureCount = 0;
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === CircuitState.HALF_OPEN) {
      this.state = CircuitState.OPEN;
      console.log('[CircuitBreaker] Transitioning to OPEN - half-open test failed');
    } else if (this.failureCount >= this.threshold) {
      this.state = CircuitState.OPEN;
      console.log(`[CircuitBreaker] Transitioning to OPEN - ${this.failureCount} failures`);
    }
  }

  private shouldAttemptReset(): boolean {
    return (
      this.lastFailureTime !== undefined &&
      Date.now() - this.lastFailureTime >= this.resetTimeoutMs
    );
  }

  getState(): CircuitState {
    return this.state;
  }

  getFailureCount(): number {
    return this.failureCount;
  }

  reset(): void {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.lastFailureTime = undefined;
    this.successCount = 0;
    console.log('[CircuitBreaker] Manual reset');
  }
}
