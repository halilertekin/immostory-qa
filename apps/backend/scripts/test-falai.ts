
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
// We don't import fal from @fal-ai/client directly to avoid needing env vars loaded there implicitly, 
// using axios for raw HTTP request if possible or simulating specific check.
// However, Fal.ai client is best tested by making a request. 
// Standard Fal endpoints like /fal-ai/ai-avatar/single-text/health ?? Or just checking balance/queue.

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

const apiKey = process.env.FAL_KEY;

console.log('Checking Fal.ai connection...');
console.log('API Key present:', !!apiKey);

if (!apiKey) {
    console.error('Error: FAL_KEY is not defined in .env');
    process.exit(1);
}

// Extract Key ID and Secret from FAL_KEY (id:secret)
const [keyId, keySecret] = (apiKey || '').split(':');

async function testFalAi() {
    if (!keyId || !keySecret) {
        console.error('Error: FAL_KEY format is invalid (expected KEY_ID:KEY_SECRET)');
        process.exit(1);
    }

    try {
        // Fal.ai doesn't have a simple "whoami" but we can try to list queue or specific model details 
        // or use the proxy endpoint if available. 
        // Actually, best "smoke" is to call a very cheap/free endpoint or just invalid input to check auth.
        // Fal doesn't verify keys on client init.

        // We will try to fetch a model's details or similar info if possible w/o inference.
        // Documentation says we can GET `https://api.fal.ai/models/{model_id}` maybe?
        // Let's try `https://api.fal.ai/v1/health` or `https://queue.fal.run/fal-ai/ai-avatar/single-text` options?

        // NOTE: Fal uses "Authorization: Key {id}:{secret}"

        console.log('Attempting to list request queue for model fal-ai/ai-avatar/single-text via simple HTTP check...');

        // We'll try to get the status of a fake request ID - if we get 404 (Not Found) it means Auth worked.
        // If we get 401 it means Auth failed.
        const fakeRequestId = '00000000-0000-0000-0000-000000000000';
        const response = await axios.get(`https://queue.fal.run/fal-ai/fast-sdxl/requests/${fakeRequestId}/status`, {
            headers: {
                'Authorization': `Key ${apiKey}`,
                'Content-Type': 'application/json'
            },
            validateStatus: (status) => status < 500
        });

        if (response.status === 401 || response.status === 403) {
            console.error('❌ Fal.ai Auth failed (401/403). Check FAL_KEY.');
            process.exit(1);
        } else {
            // Any other response (like 404 or 200) means auth headers were accepted.
            console.log('✅ Fal.ai Connection successful (Auth passed).');
            console.log('Response status:', response.status);
        }

    } catch (error: any) {
        console.error('❌ Fal.ai Connection failed');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Error:', error.message);
        }
        process.exit(1);
    }
}

testFalAi();
