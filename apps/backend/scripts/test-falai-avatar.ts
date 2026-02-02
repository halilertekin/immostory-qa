/**
 * Fal.ai Avatar Smoke Test
 * 
 * Tests the Fal.ai ai-avatar/single-text API with a sample image and text.
 * Run with: npx ts-node scripts/test-falai-avatar.ts
 */

import { fal } from '@fal-ai/client';
import * as path from 'path';

// Load environment variables using require
// eslint-disable-next-line @typescript-eslint/no-var-requires
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const FAL_KEY = process.env.FAL_KEY;
const FAL_AVATAR_MODEL = process.env.FAL_AVATAR_MODEL || 'fal-ai/ai-avatar/single-text';
const FAL_AVATAR_VOICE = process.env.FAL_AVATAR_VOICE || 'Bill';

// Sample image URL (public avatar image for testing)
const TEST_IMAGE_URL = 'https://storage.fal.media/files/profile/profile-1.png';

// Sample text for TTS
const TEST_TEXT = 'Hello, this is a test of the Fal AI avatar generation system. Welcome to the property tour!';

async function main() {
    console.log('='.repeat(60));
    console.log('FAL.AI AVATAR SMOKE TEST');
    console.log('='.repeat(60));

    // Check credentials
    if (!FAL_KEY) {
        console.error('❌ FAL_KEY not found in environment variables');
        process.exit(1);
    }

    console.log('✅ FAL_KEY found');
    console.log(`📦 Model: ${FAL_AVATAR_MODEL}`);
    console.log(`🎤 Voice: ${FAL_AVATAR_VOICE}`);
    console.log(`🖼️  Image: ${TEST_IMAGE_URL}`);
    console.log(`📝 Text: ${TEST_TEXT.slice(0, 50)}...`);
    console.log('');

    // Configure Fal.ai client
    fal.config({ credentials: FAL_KEY });
    console.log('✅ Fal.ai client configured');

    // Build input
    const input = {
        image_url: TEST_IMAGE_URL,
        text_input: TEST_TEXT,
        voice: FAL_AVATAR_VOICE,
        prompt: 'A realistic talking presenter narrating a real estate listing.',
    };

    console.log('');
    console.log('📤 Input parameters:');
    console.log(JSON.stringify(input, null, 2));
    console.log('');

    // Start generation
    console.log('🚀 Starting avatar generation...');
    const startTime = Date.now();

    try {
        const result = await fal.subscribe(FAL_AVATAR_MODEL, {
            input,
            logs: true,
            onQueueUpdate: (update) => {
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                if (update.status === 'IN_QUEUE') {
                    console.log(`⏳ [${elapsed}s] In queue - position: ${(update as any).queue_position || 'unknown'}`);
                } else if (update.status === 'IN_PROGRESS') {
                    const logs = update.logs?.map(l => l.message).join(', ') || 'processing...';
                    console.log(`🔄 [${elapsed}s] In progress - ${logs}`);
                } else if (update.status === 'COMPLETED') {
                    console.log(`✅ [${elapsed}s] Completed`);
                }
            },
        });

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log('');
        console.log(`✅ Generation completed in ${elapsed}s`);
        console.log('');

        // Parse result
        console.log('📥 Raw result keys:', Object.keys(result || {}));

        const data = (result as any)?.data || result;
        const videoUrl =
            data?.video?.url ||
            data?.video_url ||
            data?.output?.video?.url ||
            data?.output?.video_url ||
            (result as any)?.video?.url ||
            (result as any)?.video_url;

        if (videoUrl) {
            console.log('');
            console.log('🎬 VIDEO URL:', videoUrl);
            console.log('');
            console.log('✅ SMOKE TEST PASSED!');
        } else {
            console.log('');
            console.log('❌ No video URL found in response');
            console.log('Response structure:', JSON.stringify(result, null, 2).slice(0, 1000));
            console.log('');
            console.log('❌ SMOKE TEST FAILED!');
            process.exit(1);
        }

    } catch (error: any) {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log('');
        console.log(`❌ Error after ${elapsed}s`);
        console.log('Error message:', error?.message || error);
        if (error?.body) {
            console.log('Error body:', JSON.stringify(error.body, null, 2).slice(0, 500));
        }
        console.log('');
        console.log('❌ SMOKE TEST FAILED!');
        process.exit(1);
    }
}

main();
