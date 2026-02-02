import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { KlingAiService } from './klingai.service';

@Module({
  imports: [ConfigModule],
  providers: [KlingAiService],
  exports: [KlingAiService],
})
export class KlingAiModule {}
