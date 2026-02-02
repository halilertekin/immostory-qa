#!/usr/bin/env node
/**
 * End-to-End Avatar Smoke Test
 * 
 * Tests the full avatar pipeline:
 * 1. ElevenLabs TTS -> generates audio
 * 2. Upload audio to Fal.ai storage
 * 3. Fal.ai ai-avatar -> generates talking avatar video
 * 
 * Run with: node scripts/test-avatar-e2e.js
 */

const { fal } = require('@fal-ai/client');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

// Load environment variables manually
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

// Config
const FAL_KEY = process.env.FAL_KEY;
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;

// Test parameters
const TEST_TEXT = 'Welcome to this beautiful property! This stunning home features modern design and spacious rooms.';
const TEST_IMAGE_URL = 'https://v3.fal.media/files/panda/HuM21CXMf0q7OO2zbvwhV_c4533aada79a495b90e50e32dc9b83a8.png';
const TEST_VOICE_ID = '21m00Tcm4TlvDq8ikWAM'; // Rachel voice from ElevenLabs (Female)

async function generateElevenLabsTTS(text, voiceId) {
    console.log('\n📢 Step 1: Generating TTS with ElevenLabs...');
    console.log(`   Voice ID: ${voiceId}`);
    console.log(`   Text: ${text.slice(0, 50)}...`);

    const response = await axios({
        method: 'POST',
        url: `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        headers: {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': ELEVENLABS_API_KEY,
        },
        data: {
            text,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
                stability: 0.5,
                similarity_boost: 0.75,
            },
        },
        responseType: 'arraybuffer',
    });

    // Save to temp file
    const audioPath = path.join(__dirname, '../tmp', `tts_test_${Date.now()}.mp3`);
    await fs.promises.mkdir(path.dirname(audioPath), { recursive: true });
    await fs.promises.writeFile(audioPath, response.data);

    const stats = await fs.promises.stat(audioPath);
    console.log(`   ✅ Audio saved: ${audioPath}`);
    console.log(`   📁 Size: ${(stats.size / 1024).toFixed(1)} KB`);

    return audioPath;
}

async function uploadToFalStorage(audioPath) {
    console.log('\n📤 Step 2: Uploading audio to Fal.ai storage...');

    const fileBuffer = await fs.promises.readFile(audioPath);
    const blob = new Blob([fileBuffer], { type: 'audio/mpeg' });

    const uploadResult = await fal.storage.upload(blob);
    const audioUrl = typeof uploadResult === 'string' ? uploadResult : uploadResult.url;

    console.log(`   ✅ Uploaded: ${audioUrl.slice(0, 60)}...`);
    return audioUrl;
}

async function generateFalAiAvatar(imageUrl, audioUrl) {
    console.log('\n🎬 Step 3: Generating avatar video with Fal.ai...');
    console.log(`   Image: ${imageUrl.slice(0, 50)}...`);
    console.log(`   Audio: ${audioUrl.slice(0, 50)}...`);

    // Use the base ai-avatar model (requires audio_url)
    const MODEL = 'fal-ai/ai-avatar';

    const input = {
        image_url: imageUrl,
        audio_url: audioUrl,
        prompt: 'A professional presenter narrating a property tour with natural expressions.',
        resolution: '480p',
        acceleration: 'regular',
    };

    console.log(`   Model: ${MODEL}`);
    console.log(`   Input: ${JSON.stringify({ ...input, audio_url: '[UPLOADED]' }, null, 2)}`);

    const startTime = Date.now();

    const result = await fal.subscribe(MODEL, {
        input,
        logs: true,
        onQueueUpdate: (update) => {
            const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
            if (update.status === 'IN_QUEUE') {
                const pos = update.queue_position || 'unknown';
                console.log(`   ⏳ [${elapsed}s] In queue - position: ${pos}`);
            } else if (update.status === 'IN_PROGRESS') {
                console.log(`   🔄 [${elapsed}s] Processing...`);
            } else if (update.status === 'COMPLETED') {
                console.log(`   ✅ [${elapsed}s] Completed`);
            }
        },
    });

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`\n   ⏱️  Total generation time: ${elapsed}s`);

    return result;
}

async function main() {
    console.log('═'.repeat(60));
    console.log('END-TO-END AVATAR SMOKE TEST');
    console.log('═'.repeat(60));

    // Validate credentials
    if (!FAL_KEY) {
        console.error('❌ FAL_KEY not found');
        process.exit(1);
    }
    if (!ELEVENLABS_API_KEY) {
        console.error('❌ ELEVENLABS_API_KEY not found');
        process.exit(1);
    }

    console.log('✅ FAL_KEY:', FAL_KEY.substring(0, 15) + '...');
    console.log('✅ ELEVENLABS_API_KEY:', ELEVENLABS_API_KEY.substring(0, 10) + '...');

    // Configure Fal.ai
    fal.config({ credentials: FAL_KEY });
    console.log('✅ Fal.ai client configured');

    const startTime = Date.now();

    try {
        // Step 1: Generate TTS
        const audioPath = await generateElevenLabsTTS(TEST_TEXT, TEST_VOICE_ID);

        // Step 2: Upload to Fal storage
        const audioUrl = await uploadToFalStorage(audioPath);

        // Step 3: Generate avatar
        const result = await generateFalAiAvatar(TEST_IMAGE_URL, audioUrl);

        // Parse result
        console.log('\n📥 Result:');
        console.log('   Keys:', Object.keys(result || {}));

        const videoUrl = result.video && result.video.url ? result.video.url : null;

        if (videoUrl) {
            console.log('\n' + '═'.repeat(60));
            console.log('🎉 SUCCESS!');
            console.log('═'.repeat(60));
            console.log(`🎬 Video URL: ${videoUrl}`);
            console.log(`⏱️  Total time: ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
            console.log('\n✅ SMOKE TEST PASSED!\n');
        } else {
            console.log('\n❌ No video URL in response');
            console.log('Response:', JSON.stringify(result, null, 2).slice(0, 500));
            console.log('\n❌ SMOKE TEST FAILED!\n');
            process.exit(1);
        }

        // Cleanup
        try {
            await fs.promises.unlink(audioPath);
            console.log('🧹 Cleaned up temp audio file');
        } catch (e) {
            // ignore
        }

    } catch (error) {
        console.log('\n❌ Error:', error.message || error);
        if (error.body) {
            console.log('Error body:', JSON.stringify(error.body, null, 2).slice(0, 500));
        }
        if (error.response) {
            console.log('Response status:', error.response.status);
            console.log('Response data:', JSON.stringify(error.response.data).slice(0, 500));
        }
        console.log('\n❌ SMOKE TEST FAILED!\n');
        process.exit(1);
    }
}

main();
