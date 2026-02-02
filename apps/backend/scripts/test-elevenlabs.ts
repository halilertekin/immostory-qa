
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';

// Manual .env loading
const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split('\n').forEach(line => {
        const match = line.match(/^\s*([\w_]+)\s*=\s*(.*)?\s*$/);
        if (match) {
            const key = match[1];
            let value = match[2] || '';
            if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
            if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
            if (!process.env[key]) process.env[key] = value;
        }
    });
}

const apiKey = process.env.ELEVENLABS_API_KEY;

console.log('Checking ElevenLabs connection...');
console.log('API Key present:', !!apiKey);

if (!apiKey) {
    console.error('Error: ELEVENLABS_API_KEY is not defined in .env');
    process.exit(1);
}

async function testElevenLabs() {
    try {
        const response = await axios.get('https://api.elevenlabs.io/v1/voices', {
            headers: { 'xi-api-key': apiKey },
            timeout: 10000
        });

        if (response.status === 200) {
            console.log('✅ ElevenLabs Connection successful!');
            console.log(`Found ${response.data.voices.length} voices.`);
            if (response.data.voices.length > 0) {
                console.log('First voice:', response.data.voices[0].name, `(${response.data.voices[0].voice_id})`);
            }
        } else {
            console.log(`⚠️  Unexpected status code: ${response.status}`);
        }

    } catch (error: any) {
        console.error('❌ ElevenLabs Connection failed');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Error:', error.message);
        }
        process.exit(1);
    }
}

testElevenLabs();
