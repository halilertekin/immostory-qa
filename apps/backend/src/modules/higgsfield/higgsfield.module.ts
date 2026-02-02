import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HiggsfieldService } from './higgsfield.service';
import { HiggsfieldController } from './higgsfield.controller';

@Module({
  imports: [ConfigModule],
  controllers: [HiggsfieldController],
  providers: [HiggsfieldService],
  exports: [HiggsfieldService],
})
export class HiggsfieldModule {}
