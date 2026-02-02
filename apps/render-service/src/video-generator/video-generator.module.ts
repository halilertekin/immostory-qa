import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RemotionService } from './remotion.service';
import { FFmpegService } from './ffmpeg.service';
import { VideoGeneratorService } from './video-generator.service';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [ConfigModule, CacheModule],
  providers: [RemotionService, FFmpegService, VideoGeneratorService],
  exports: [VideoGeneratorService, RemotionService],
})
export class VideoGeneratorModule {}
