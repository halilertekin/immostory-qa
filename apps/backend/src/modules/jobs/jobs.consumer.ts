import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { QueueService } from '../queue/queue.service';
import { VideoGeneratorService } from '../video-generator/video-generator.service';
import { JobsService } from './jobs.service';
import { JobStatus, VideoStyle } from '@dakdak/shared';
import { ScrapedListing } from '../scraper/dto/scraped-listing.dto';

@Injectable()
export class JobsConsumer implements OnModuleInit {
    private readonly logger = new Logger(JobsConsumer.name);

    constructor(
        private readonly queue: QueueService,
        private readonly videoGenerator: VideoGeneratorService,
        private readonly jobsService: JobsService,
    ) { }

    async onModuleInit() {
        this.logger.log('=== JobsConsumer Initializing ===');
        this.logger.log('Dependencies injected:');
        this.logger.log(`  - QueueService: ${this.queue ? '✓' : '✗'}`);
        this.logger.log(`  - VideoGeneratorService: ${this.videoGenerator ? '✓' : '✗'}`);
        this.logger.log(`  - JobsService: ${this.jobsService ? '✓' : '✗'}`);

        // Wait for QueueService to connect before starting consumer
        await this.waitForQueueServiceAndStartConsuming();
    }

    /**
     * Wait for QueueService to be connected before starting consumption
     * Prevents race condition where consumer tries to consume before connection is ready
     */
    private async waitForQueueServiceAndStartConsuming(): Promise<void> {
        const maxWaitTime = 60000; // 60 seconds max wait
        const checkInterval = 500; // Check every 500ms
        let elapsedTime = 0;

        this.logger.log('Waiting for QueueService to connect to RabbitMQ...');

        while (elapsedTime < maxWaitTime) {
            // Check if QueueService is connected using the public isReady() method
            if (this.queue.isReady()) {
                this.logger.log(`✓ QueueService connected after ${(elapsedTime / 1000).toFixed(1)}s`);
                try {
                    await this.startConsuming();
                    return;
                } catch (error) {
                    this.logger.error('Failed to start consuming:', error);
                    return;
                }
            }

            // Wait before checking again
            await new Promise(resolve => setTimeout(resolve, checkInterval));
            elapsedTime += checkInterval;

            // Log progress every 5 seconds
            if (elapsedTime > 0 && elapsedTime % 5000 === 0) {
                this.logger.log(`Still waiting for QueueService connection... (${(elapsedTime / 1000).toFixed(1)}s elapsed)`);
            }
        }

        this.logger.error(`❌ Timeout: QueueService did not connect within ${maxWaitTime / 1000}s`);
    }

    private async startConsuming() {
        this.logger.log('-> Attempting to consume from video-generate queue...');
        await this.queue.consume(
            'video-generate',
            async (data: any) => {
                this.logger.log(`✓ Received message: ${JSON.stringify({ videoId: data.videoId, ...data })}`);
                await this.processVideoJob(data);
            },
            1, // Process 1 video at a time per instance
        );
        this.logger.log('✓ Successfully consuming from video-generate queue');
    }

    private async processVideoJob(data: any) {
        const { videoId, ...options } = data;
        this.logger.log(`[${videoId}] -> Processing video job from queue`);

        try {
            // 1. Fetch job to get latest status/data
            this.logger.log(`[${videoId}]   Fetching job details...`);
            const job = await this.jobsService.getJobById(videoId);
            if (!job) {
                this.logger.error(`[${videoId}] ✗ Job not found`);
                return;
            }
            this.logger.log(`[${videoId}]   ✓ Job fetched (status: ${job.status})`);

            if (job.status === JobStatus.Cancelled || job.status === JobStatus.Failed) {
                this.logger.warn(`[${videoId}] ⚠ Job is ${job.status}, skipping processing`);
                return;
            }

            // 2. Extract listing data
            this.logger.log(`[${videoId}]   Extracting listing data...`);
            const listingData = job.previewData as unknown as ScrapedListing;
            if (!listingData) {
                throw new Error('No preview data found for job');
            }
            this.logger.log(`[${videoId}]   ✓ Listing data extracted (${listingData.title?.substring(0, 50)}...)`);

            // 3. Delegate the entire generation and handling process to JobsService
            this.logger.log(`[${videoId}]   Delegating to JobsService.processVideoGeneration...`);
            await this.jobsService.processVideoGeneration(videoId, listingData, {
                language: options.language || 'nl',
                style: options.style || 'landscape',
                duration: options.duration || 45,
                storyStyle: options.storyStyle,
                motionProfile: options.motionProfile,
                renderer: options.renderer,
                voiceId: options.voiceId,
                musicId: options.musicId,
                musicVolume: options.musicVolume,
                avatarConfig: options.avatarConfig,
            });

            this.logger.log(`[${videoId}] ✓ Video job processing completed`);

        } catch (error) {
            this.logger.error(`[${videoId}] ✗ Failed to process job:`, error);
            await this.jobsService.handleJobFailure(videoId, error);
        }
    }
}
