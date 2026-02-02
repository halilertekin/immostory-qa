import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HeyGenService } from './heygen.service';
import { HeyGenController } from './heygen.controller';

@Module({
  imports: [ConfigModule],
  controllers: [HeyGenController],
  providers: [HeyGenService],
  exports: [HeyGenService],
})
export class HeyGenModule {}
