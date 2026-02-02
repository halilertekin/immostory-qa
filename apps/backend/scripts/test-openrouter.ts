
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

const apiKey = process.env.OPENROUTER_API_KEY;

console.log('Checking OpenRouter connection...');
console.log('API Key present:', !!apiKey);

if (!apiKey) {
    console.error('Error: OPENROUTER_API_KEY is not defined in .env');
    process.exit(1);
}

async function testOpenRouter() {
    try {
        const response = await axios.get('https://openrouter.ai/api/v1/models', {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
            },
            timeout: 10000
        });

        if (response.status === 200) {
            console.log('✅ OpenRouter Connection successful!');
            const data = response.data?.data || response.data;
            console.log(`Found ${data.length} models.`);
            if (data.length > 0) {
                console.log('First model:', data[0].id);
            }
        } else {
            console.log(`⚠️  Unexpected status code: ${response.status}`);
        }

    } catch (error: any) {
        console.error('❌ OpenRouter Connection failed');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Error:', error.message);
        }
        process.exit(1);
    }
}

testOpenRouter();
