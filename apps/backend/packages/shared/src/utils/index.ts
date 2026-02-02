import * as crypto from 'crypto';

// =============================================================================
// HMAC Signature Utilities
// =============================================================================

/**
 * Generate HMAC signature for webhook payloads
 */
export function generateWebhookSignature(payload: string, secret: string, timestamp: number): string {
  const data = `${timestamp}.${payload}`;
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

/**
 * Verify HMAC signature from webhook
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string,
  timestamp: number,
  maxAgeMs: number = 300000, // 5 minutes
): boolean {
  // Check timestamp freshness
  const now = Date.now();
  if (Math.abs(now - timestamp) > maxAgeMs) {
    return false;
  }

  // Verify signature
  const expectedSignature = generateWebhookSignature(payload, secret, timestamp);
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
}

// =============================================================================
// Pagination Utilities
// =============================================================================

export interface PaginationParams {
  page?: number;
  limit?: number;
}

export interface PaginationResult {
  offset: number;
  limit: number;
  page: number;
}

export function parsePagination(
  params: PaginationParams,
  defaultLimit: number = 20,
  maxLimit: number = 100,
): PaginationResult {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(maxLimit, Math.max(1, params.limit ?? defaultLimit));
  const offset = (page - 1) * limit;

  return { offset, limit, page };
}

export function createPaginationMeta(
  total: number,
  page: number,
  limit: number,
): {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
} {
  const totalPages = Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

// =============================================================================
// String Utilities
// =============================================================================

/**
 * Slugify a string for URL-safe usage
 */
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Truncate text with ellipsis
 */
export function truncate(str: string, maxLength: number, suffix: string = '...'): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - suffix.length).trim() + suffix;
}

/**
 * Generate random string (for IDs, tokens, etc.)
 */
export function generateRandomString(length: number = 32): string {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

// =============================================================================
// Price Formatting
// =============================================================================

/**
 * Format price with Euro symbol and thousands separator
 */
export function formatPrice(
  price: number,
  options: {
    currency?: string;
    locale?: string;
    showDecimals?: boolean;
  } = {},
): string {
  const { currency = 'EUR', locale = 'nl-BE', showDecimals = false } = options;

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(price);
}

/**
 * Format price range
 */
export function formatPriceRange(minPrice?: number, maxPrice?: number): string {
  if (minPrice && maxPrice) {
    return `${formatPrice(minPrice)} - ${formatPrice(maxPrice)}`;
  }
  if (minPrice) {
    return `From ${formatPrice(minPrice)}`;
  }
  if (maxPrice) {
    return `Up to ${formatPrice(maxPrice)}`;
  }
  return 'Any price';
}

// =============================================================================
// Area Formatting
// =============================================================================

/**
 * Format area in square meters
 */
export function formatArea(area: number, locale: string = 'nl-BE'): string {
  return `${new Intl.NumberFormat(locale).format(area)} m²`;
}

// =============================================================================
// Date Utilities
// =============================================================================

/**
 * Format date for display
 */
export function formatDate(
  date: Date | string,
  options: Intl.DateTimeFormatOptions = {},
  locale: string = 'nl-BE',
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...options,
  });
}

/**
 * Get relative time string (e.g., "2 hours ago")
 */
export function getRelativeTime(date: Date | string, locale: string = 'nl-BE'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  if (diffDays > 30) {
    return formatDate(d, { year: 'numeric', month: 'short', day: 'numeric' }, locale);
  }
  if (diffDays > 0) {
    return rtf.format(-diffDays, 'day');
  }
  if (diffHours > 0) {
    return rtf.format(-diffHours, 'hour');
  }
  if (diffMinutes > 0) {
    return rtf.format(-diffMinutes, 'minute');
  }
  return rtf.format(-diffSeconds, 'second');
}

// =============================================================================
// Validation Utilities
// =============================================================================

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validate Belgian postal code (4 digits)
 */
export function isValidBelgianPostalCode(code: string): boolean {
  return /^[1-9]\d{3}$/.test(code);
}

/**
 * Validate URL format
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

// =============================================================================
// Geolocation Utilities
// =============================================================================

/**
 * Calculate distance between two coordinates (Haversine formula)
 * Returns distance in kilometers
 */
export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371; // Earth's radius in km
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

// =============================================================================
// Object Utilities
// =============================================================================

/**
 * Remove undefined values from object
 */
export function removeUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

/**
 * Deep clone an object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Pick specific keys from object
 */
export function pick<T extends object, K extends keyof T>(obj: T, keys: K[]): Pick<T, K> {
  return keys.reduce(
    (acc, key) => {
      if (key in obj) {
        acc[key] = obj[key];
      }
      return acc;
    },
    {} as Pick<T, K>,
  );
}

/**
 * Omit specific keys from object
 */
export function omit<T extends object, K extends keyof T>(obj: T, keys: K[]): Omit<T, K> {
  const result = { ...obj };
  keys.forEach((key) => delete result[key]);
  return result as Omit<T, K>;
}
