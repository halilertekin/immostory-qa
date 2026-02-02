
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

const apiKey = process.env.HIGGSFIELD_API_KEY;
const apiSecret = process.env.HIGGSFIELD_API_SECRET; // Optional, might be same as key
const baseUrl = process.env.HIGGSFIELD_API_BASE_URL || 'https://platform.higgsfield.ai';

console.log('Checking Higgsfield connection...');
console.log('API Key present:', !!apiKey);

if (!apiKey) {
    console.error('Error: HIGGSFIELD_API_KEY is not defined in .env');
    process.exit(1);
}

const keyToUse = apiSecret ? `Key ${apiKey}:${apiSecret}` : `Key ${apiKey}:${apiKey}`;

async function testHiggsfield() {
    try {
        // Higgsfield does not have a generic "list models" that is public/common, 
        // but we can try to hit an endpoint like /avatars if it existed or just verify auth.
        // Based on service code, they don't seem to have a simple 'GET /status'. 
        // We will try GET /avatars as the service attempts, or fail gracefully if 404 but auth is valid.

        // NOTE: The service code catches 404s on /avatars. We'll do the same. 
        // If we get 401/403 it means auth failed. 404 means auth might be good but endpoint is wrong.

        console.log(`Connecting to ${baseUrl}...`);

        const response = await axios.get(`${baseUrl}/avatars`, {
            headers: {
                'Authorization': keyToUse,
                'Accept': 'application/json',
            },
            timeout: 10000,
            validateStatus: (status) => status < 500 // Accept 404s to distinguish from network/auth errors
        });

        if (response.status === 200) {
            console.log('✅ Higgsfield Connection successful!');
            console.log('Avatars endpoint found.');
            if (response.data?.avatars) {
                console.log(`Found ${response.data.avatars.length} avatars.`);
            }
        } else if (response.status === 404) {
            console.log('✅ Higgsfield Connection likely successful (Auth pass).');
            console.log('Warning: /avatars endpoint returned 404, but we connected. This is expected if the API schema is different.');
        } else if (response.status === 401 || response.status === 403) {
            console.error('❌ Higgsfield Auth failed (401/403). Check API Key/Secret.');
            process.exit(1);
        } else {
            console.log(`⚠️  Unexpected status code: ${response.status}`);
        }

    } catch (error: any) {
        console.error('❌ Higgsfield Connection failed');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Error:', error.message);
        }
        process.exit(1);
    }
}

testHiggsfield();
