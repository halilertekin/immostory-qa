import { Module } from '@nestjs/common';
import { ProgressService } from './progress.service';

/**
 * Progress module for real-time render progress reporting
 */
@Module({
  providers: [ProgressService],
  exports: [ProgressService],
})
export class ProgressModule {}
