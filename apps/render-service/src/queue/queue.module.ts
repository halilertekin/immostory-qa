import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RenderServiceConsumer } from './render.consumer';
import { JobsModule } from '../jobs/jobs.module';
import { RenderModule } from '../render/render.module';
import { ProgressModule } from '../progress/progress.module';

@Module({
  imports: [JobsModule, RenderModule, ProgressModule],
  providers: [RenderServiceConsumer],
  exports: [],
})
export class QueueModule {
  static register(config: ConfigService) {
    return {
      module: QueueModule,
      imports: [JobsModule, RenderModule, ProgressModule],
      providers: [
        {
          provide: 'QUEUE_CONFIG',
          useFactory: (config: ConfigService) => ({
            rabbitmqUrl: config.get<string>('RABBITMQ_URL', 'amqp://guest:guest@localhost:5672'),
            renderQueueName: 'render-jobs',
            deadLetterQueueName: 'render-deadletter',
            prefetchCount: 1,
          }),
          inject: [ConfigService],
        },
      ],
    };
  }
}
