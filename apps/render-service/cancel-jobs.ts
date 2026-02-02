
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { videoJobs } from './src/database/schema';
import { eq, or } from 'drizzle-orm';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '.env') });

async function cancelPendingJobs() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        console.error('DATABASE_URL is not set');
        process.exit(1);
    }

    const queryClient = postgres(connectionString);
    const db = drizzle(queryClient);

    console.log('Cancelling all pending and processing jobs...');

    try {
        const result = await db
            .update(videoJobs)
            .set({
                status: 'cancelled',
                errorMessage: 'Cancelled by user request',
                updatedAt: new Date()
            } as any)
            .where(
                or(
                    eq(videoJobs.status, 'pending'),
                    eq(videoJobs.status, 'processing'),
                    eq(videoJobs.status, 'rendering'),
                    eq(videoJobs.status, 'generating_voice'),
                    eq(videoJobs.status, 'generating_story'),
                    eq(videoJobs.status, 'generating_subtitles')
                )
            )
            .returning();

        console.log(`Cancelled ${result.length} jobs.`);

        // Log cancelled job IDs
        result.forEach(job => {
            console.log(`- Job ${job.id} cancelled`);
        });

    } catch (error) {
        console.error('Failed to cancel jobs:', error);
    } finally {
        await queryClient.end();
    }
}

cancelPendingJobs();
