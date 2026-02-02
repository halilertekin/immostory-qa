import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EffectsEngineService } from './effects-engine.service';
import { FalAiModule } from '../falai/falai.module';
import { AIModule } from '../ai/ai.module';

@Module({
  imports: [ConfigModule, FalAiModule, AIModule],
  providers: [EffectsEngineService],
  exports: [EffectsEngineService],
})
export class EffectsEngineModule { }
