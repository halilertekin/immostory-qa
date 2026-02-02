import { Module, forwardRef } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import { QueueModule } from '../queue/queue.module';
import { ScraperModule } from '../scraper/scraper.module';
import { VideoGeneratorModule } from '../video-generator/video-generator.module';
import { JobsConsumer } from './jobs.consumer';


import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [forwardRef(() => QueueModule), ScraperModule, VideoGeneratorModule, StorageModule],
  controllers: [JobsController],
  providers: [JobsService, JobsConsumer],
  exports: [JobsService, JobsConsumer],
})
export class JobsModule { }
