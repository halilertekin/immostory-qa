import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import * as path from 'path';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';

// Config
import { configuration } from './config/configuration';
import { validationSchema } from './config/validation';

// Database
import { DatabaseModule } from './database/database.module';
import { CacheModule } from './common/cache/cache.module';

// Modules
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ListingsModule } from './modules/listings/listings.module';
import { VideosModule } from './modules/videos/videos.module';
import { WorkflowsModule } from './modules/workflows/workflows.module';
import { SocialModule } from './modules/social/social.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { QueueModule } from './modules/queue/queue.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { AIModule } from './modules/ai/ai.module';
import { StorageModule } from './modules/storage/storage.module';
import { HiggsfieldModule } from './modules/higgsfield/higgsfield.module';
import { AdminModule } from './modules/admin/admin.module';
import { StripeModule } from './modules/payments/stripe.module';

// Health check
import { HealthController } from './health.controller';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        // Prefer backend-local env regardless of CWD:
        // - If CWD is repo root, this points to <root>/apps/backend/.env
        // - If CWD is apps/backend, the first path won't exist, but the second will (<cwd>/.env)
        path.resolve(process.cwd(), 'apps/backend/.env'),
        path.resolve(process.cwd(), '.env'),
        path.resolve(process.cwd(), '..', '.env'),
      ],
      load: [configuration],
      validationSchema,
      validationOptions: {
        abortEarly: true,
      },
    }),

    // Cache
    CacheModule,

    // Rate limiting
    ThrottlerModule.forRoot([
      {
        name: 'short',
        ttl: 1000,
        limit: 100000,
      },
      {
        name: 'medium',
        ttl: 10000,
        limit: 100000,
      },
      {
        name: 'long',
        ttl: 60000,
        limit: 100000,
      },
    ]),

    // Database
    DatabaseModule,

    // Feature modules
    AuthModule,
    UsersModule,
    ListingsModule,
    VideosModule,
    WorkflowsModule,
    SocialModule,
    NotificationsModule,
    QueueModule,
    JobsModule,
    AIModule,
    StorageModule,
    HiggsfieldModule,
    AdminModule,
    StripeModule,

    // Static Files
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'tmp', 'videos'),
      serveRoot: '/api/static/videos',
      serveStaticOptions: {
        index: false,
      },
    }),
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule { }
