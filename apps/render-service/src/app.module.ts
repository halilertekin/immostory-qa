import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthModule } from './health/health.module';
import { RenderModule } from './render/render.module';
import { QueueModule } from './queue/queue.module';
import { DatabaseModule } from './database/database.module';
import { ProgressModule } from './progress/progress.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    DatabaseModule,
    HealthModule,
    RenderModule,
    QueueModule,
    ProgressModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
