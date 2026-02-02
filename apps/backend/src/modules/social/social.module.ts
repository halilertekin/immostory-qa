import { Module } from '@nestjs/common';
import { SocialService } from './social.service';
import { SocialController } from './social.controller';
import { DatabaseModule } from '../../database/database.module';
import { QueueModule } from '../queue/queue.module';
import type { Database } from '../../database/database.module';

@Module({
  imports: [DatabaseModule, QueueModule],
  controllers: [SocialController],
  providers: [SocialService],
  exports: [SocialService],
})
export class SocialModule {}
