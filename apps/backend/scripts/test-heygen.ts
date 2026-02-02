
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';

// Manual .env loading
const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) {
    console.log('Loading .env file...');
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split('\n').forEach(line => {
        // Basic parsing: KEY=VALUE
        const match = line.match(/^\s*([\w_]+)\s*=\s*(.*)?\s*$/);
        if (match) {
            const key = match[1];
            let value = match[2] || '';
            // Remove double quotes if wrapping the value
            if (value.startsWith('"') && value.endsWith('"')) {
                value = value.slice(1, -1);
            }
            // Remove single quotes
            if (value.startsWith("'") && value.endsWith("'")) {
                value = value.slice(1, -1);
            }

            if (!process.env[key]) {
                process.env[key] = value;
            }
        }
    });
}

// Key priority: 1. CLI Argument, 2. Environment Variable
const apiKey = process.argv[2] || process.env.HEYGEN_API_KEY;

console.log('Checking HeyGen connection...');
console.log('API Key present:', !!apiKey);

if (!apiKey) {
    console.error('Error: HEYGEN_API_KEY is not defined in .env and not provided as argument.');
    console.error('Usage: tsx scripts/test-heygen.ts [API_KEY]');
    process.exit(1);
}

async function testHeyGen() {
    try {
        const response = await axios.get('https://api.heygen.com/v2/avatars', {
            headers: {
                'X-API-KEY': apiKey,
                'Accept': 'application/json',
            },
            timeout: 30000
        });

        if (response.status === 200) {
            console.log('✅ Connection successful!');
            console.log(`Found ${response.data.data.avatars.length} avatars.`);
            if (response.data.data.avatars.length > 0) {
                console.log('First avatar:', response.data.data.avatars[0].avatar_name);
            }
        } else {
            console.log(`⚠️  Unexpected status code: ${response.status}`);
        }

    } catch (error: any) {
        console.error('❌ Connection failed');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Error:', error.message);
        }
        process.exit(1);
    }
}

testHeyGen();
