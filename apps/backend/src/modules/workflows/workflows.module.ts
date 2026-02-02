import { Module } from '@nestjs/common';
import { WorkflowsService } from './workflows.service';
import { WorkflowsController } from './workflows.controller';
import { VideosModule } from '../videos/videos.module';
import { SocialModule } from '../social/social.module';

@Module({
  imports: [VideosModule, SocialModule],
  controllers: [WorkflowsController],
  providers: [WorkflowsService],
  exports: [WorkflowsService],
})
export class WorkflowsModule {}
