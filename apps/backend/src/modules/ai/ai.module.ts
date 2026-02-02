import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { StorytellerService } from './storyteller.service';
import { TTSService } from './tts.service';
import { AIController } from './ai.controller';
import { MusicService } from './music.service';
import { ReplicateService } from './replicate.service';

@Module({
  imports: [ConfigModule],
  controllers: [AIController],
  providers: [StorytellerService, TTSService, MusicService, ReplicateService],
  exports: [StorytellerService, TTSService, MusicService, ReplicateService],
})
export class AIModule {}
