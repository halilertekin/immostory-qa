import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index';

// Lazy initialization - don't throw on import
let queryClient: postgres.Sql<Record<string, never>> | null = null;
let drizzleInstance: ReturnType<typeof drizzle> | null = null;

// Get or create database connection
export function getDb() {
  if (!drizzleInstance) {
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is required');
    }

    // Create postgres.js client
    queryClient = postgres(connectionString, {
      max: 10, // Maximum connections in pool
      idle_timeout: 20, // Max idle time for connections in seconds
      connect_timeout: 10, // Connection timeout in seconds
    });

    // Create drizzle instance
    drizzleInstance = drizzle(queryClient, { schema });
  }

  return drizzleInstance;
}

// Don't export db directly - use getDb() instead
// This prevents the error during module import

// Export types
export type Database = typeof drizzleInstance;

// Export schema for direct access
export { schema };

// Utility function to close connections (for graceful shutdown)
export async function closeDatabase(): Promise<void> {
  if (queryClient) {
    await queryClient.end();
    queryClient = null;
    drizzleInstance = null;
  }
}

// Health check function
export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    const db = getDb();
    await db.execute('SELECT 1');
    return true;
  } catch (error) {
    console.error('Database connection check failed:', error);
    return false;
  }
}
