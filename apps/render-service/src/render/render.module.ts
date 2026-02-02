import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RenderController } from './render.controller';
import { RenderService } from './render.service';
import { RenderManager } from './render-manager.service';
import { WorkerPool } from './worker-pool.service';
import { VideoGeneratorModule } from '../video-generator/video-generator.module';

@Module({
  imports: [VideoGeneratorModule],
  controllers: [RenderController],
  providers: [
    RenderService,
    RenderManager,
    WorkerPool,
    {
      provide: 'RENDER_CONFIG',
      useFactory: (config: ConfigService) => ({
        maxConcurrent: config.get<number>('RENDER_MAX_CONCURRENT', 2),
        maxWorkers: config.get<number>('RENDER_MAX_WORKERS', 4),
        maxMemoryMB: config.get<number>('RENDER_MAX_MEMORY_MB', 4096),
        workerTimeout: config.get<number>('RENDER_WORKER_TIMEOUT', 600000),
        idleTimeout: config.get<number>('RENDER_IDLE_TIMEOUT', 300000),
      }),
      inject: [ConfigService],
    },
  ],
  exports: [RenderService, RenderManager, WorkerPool],
})
export class RenderModule {}
