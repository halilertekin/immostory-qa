import { Module, forwardRef } from '@nestjs/common';
import { QueueService } from './queue.service';
import { QueueController } from './queue.controller';
import { ProgressConsumer } from './progress.consumer';
import { JobsModule } from '../jobs/jobs.module';

@Module({
  imports: [forwardRef(() => JobsModule)],
  controllers: [QueueController],
  providers: [QueueService, ProgressConsumer],
  exports: [QueueService],
})
export class QueueModule {}
