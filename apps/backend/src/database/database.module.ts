import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@dakdak/database';

export type Database = ReturnType<typeof drizzle<typeof schema>>;
export const DATABASE_CONNECTION = 'DATABASE_CONNECTION';

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_CONNECTION,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const connectionString = configService.get<string>('database.url');

        if (!connectionString) {
          throw new Error('DATABASE_URL is not configured');
        }

        console.log('[Database] Connecting with pg Pool:', {
          url: connectionString.replace(/:[^:@]+@/, ':***@'),
        });

        // Use pg (node-postgres) Pool instead of postgres library
        // This works around authentication issues in the postgres library
        const pool = new Pool({
          connectionString,
          max: 10,
          idleTimeoutMillis: 20000,
          connectionTimeoutMillis: 10000,
          ssl: false, // Disable SSL for local Docker connections
        });

        return drizzle({ client: pool, schema });
      },
    },
  ],
  exports: [DATABASE_CONNECTION, DatabaseModule],
})
export class DatabaseModule {}
