#!/usr/bin/env node
/**
 * Fal.ai Avatar Smoke Test - Simple version without dotenv
 */

const { fal } = require('@fal-ai/client');
const fs = require('fs');
const path = require('path');

// Read .env file manually
function loadEnv() {
    const envPath = path.join(__dirname, '../.env');
    const content = fs.readFileSync(envPath, 'utf8');
    content.split('\n').forEach(line => {
        const match = line.match(/^([^#=]+)=(.*)$/);
        if (match) {
            const key = match[1].trim();
            const value = match[2].trim().replace(/^["']|["']$/g, '');
            if (!process.env[key]) {
                process.env[key] = value;
            }
        }
    });
}

loadEnv();

const FAL_KEY = process.env.FAL_KEY;
const FAL_AVATAR_MODEL = process.env.FAL_AVATAR_MODEL || 'fal-ai/ai-avatar/single-text';
const FAL_AVATAR_VOICE = process.env.FAL_AVATAR_VOICE || 'Bill';

// Sample image URL
const TEST_IMAGE_URL = 'https://storage.fal.media/files/profile/profile-1.png';
const TEST_TEXT = 'Hello, this is a test of Fal AI avatar.';

async function main() {
    console.log('============================================================');
    console.log('FAL.AI AVATAR SMOKE TEST');
    console.log('============================================================');

    if (!FAL_KEY) {
        console.error('ERROR: FAL_KEY not found');
        process.exit(1);
    }

    console.log('FAL_KEY:', FAL_KEY.substring(0, 15) + '...');
    console.log('Model:', FAL_AVATAR_MODEL);
    console.log('Voice:', FAL_AVATAR_VOICE);
    console.log('Image:', TEST_IMAGE_URL);
    console.log('Text:', TEST_TEXT);
    console.log('');

    fal.config({ credentials: FAL_KEY });
    console.log('Fal.ai client configured');

    const input = {
        image_url: TEST_IMAGE_URL,
        text_input: TEST_TEXT,
        voice: FAL_AVATAR_VOICE,
        prompt: 'A realistic talking presenter.',
    };

    console.log('');
    console.log('Starting avatar generation...');
    const startTime = Date.now();

    try {
        const result = await fal.subscribe(FAL_AVATAR_MODEL, {
            input,
            logs: true,
            onQueueUpdate: (update) => {
                const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
                console.log(`[${elapsed}s] ${update.status}`);
            },
        });

        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log('');
        console.log(`Completed in ${elapsed}s`);
        console.log('Result keys:', Object.keys(result || {}));

        const videoUrl = result.video && result.video.url ? result.video.url :
            (result.data && result.data.video && result.data.video.url ? result.data.video.url : null);

        if (videoUrl) {
            console.log('');
            console.log('VIDEO URL:', videoUrl);
            console.log('');
            console.log('SMOKE TEST PASSED!');
        } else {
            console.log('');
            console.log('No video URL in response');
            console.log('Full response:', JSON.stringify(result, null, 2).slice(0, 1000));
            console.log('');
            console.log('SMOKE TEST FAILED!');
            process.exit(1);
        }

    } catch (error) {
        const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log('');
        console.log(`Error after ${elapsed}s`);
        console.log('Error:', error.message || error);
        if (error.body) {
            console.log('Error body:', JSON.stringify(error.body, null, 2).slice(0, 500));
        }
        console.log('');
        console.log('SMOKE TEST FAILED!');
        process.exit(1);
    }
}

main();
