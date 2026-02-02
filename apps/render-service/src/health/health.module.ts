import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { VideoGeneratorModule } from '../video-generator/video-generator.module';

@Module({
  imports: [VideoGeneratorModule],
  controllers: [HealthController],
  providers: [],
  exports: [],
})
export class HealthModule {}
