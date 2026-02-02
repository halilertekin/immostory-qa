import { Module } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { DatabaseModule } from '../database/database.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [DatabaseModule, StorageModule],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
