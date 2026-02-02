import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AIModule } from '../ai/ai.module';
import { HiggsfieldModule } from '../higgsfield/higgsfield.module';
import { KlingAiModule } from '../klingai/klingai.module';
import { FalAiModule } from '../falai/falai.module';
import { HeyGenModule } from '../heygen/heygen.module';
import { EffectsEngineModule } from '../effects-engine/effects-engine.module';
import { IntroOutroModule } from '../intro-outro/intro-outro.module';
import { BrandModule } from '../brand/brand.module';
import { VideoGeneratorService } from './video-generator.service';
import { FFmpegService } from './ffmpeg.service';
import { SubtitleService } from './subtitle.service';
import { AvatarOrchestratorService } from './avatar-orchestrator.service';

@Module({
  imports: [
    ConfigModule,
    AIModule,
    HiggsfieldModule,
    KlingAiModule,
    FalAiModule,
    HeyGenModule,
    EffectsEngineModule,
    IntroOutroModule,
    BrandModule,
  ],
  providers: [
    VideoGeneratorService,
    FFmpegService,
    SubtitleService,
    AvatarOrchestratorService,
  ],
  exports: [
    VideoGeneratorService,
    FFmpegService,
    SubtitleService,
    AvatarOrchestratorService,
  ],
})
export class VideoGeneratorModule {}
