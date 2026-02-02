import { Module, Global } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';

const DATABASE_CONNECTION = Symbol('DATABASE_CONNECTION');
const DATABASE_CLIENT = Symbol('DATABASE_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_CLIENT,
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        if (!databaseUrl) {
          throw new Error('DATABASE_URL is not defined');
        }

        return postgres(databaseUrl, {
          max: 10,
          idle_timeout: 20,
          connect_timeout: 10,
        });
      },
      inject: [ConfigService],
    },
    {
      provide: DATABASE_CONNECTION,
      useFactory: (client: any) => {
        return drizzle(client);
      },
      inject: [DATABASE_CLIENT],
    },
  ],
  exports: [DATABASE_CONNECTION, DATABASE_CLIENT],
})
export class DatabaseModule {}

// Re-export for use in other modules
export { DATABASE_CONNECTION, DATABASE_CLIENT };
