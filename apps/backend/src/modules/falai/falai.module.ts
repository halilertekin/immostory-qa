import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { FalAiService } from './falai.service';

@Module({
  imports: [ConfigModule],
  providers: [FalAiService],
  exports: [FalAiService],
})
export class FalAiModule {}
