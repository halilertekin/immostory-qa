// Export database client and utilities
export { getDb, closeDatabase, checkDatabaseConnection } from './client';
export type { Database } from './client';

// Export all schema definitions
export * from './schema/index';

// Re-export drizzle utilities that are commonly needed
export { eq, ne, lt, lte, gt, gte, and, or, not, inArray, notInArray, isNull, isNotNull, like, ilike, sql, desc, asc, count } from 'drizzle-orm';
