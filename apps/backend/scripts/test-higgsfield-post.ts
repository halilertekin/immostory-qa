/**
 * Test Higgsfield API with POST request (model-based endpoint)
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import axios from 'axios';

const envPath = path.resolve(process.cwd(), '.env');
dotenv.config({ path: envPath });

const baseUrl = 'https://platform.higgsfield.ai';
const apiKey = process.env.HIGGSFIELD_API_KEY || '';

if (!apiKey) {
  console.error('❌ HIGGSFIELD_API_KEY missing');
  process.exit(1);
}

async function main() {
  console.log('🔍 Testing Higgsfield API with POST request...');
  console.log(`Base URL: ${baseUrl}`);
  console.log(`API Key: ${apiKey.substring(0, 8)}...${apiKey.substring(apiKey.length - 4)}`);
  console.log('');

  // Try different authentication formats
  const authFormats = [
    { name: 'Key key:secret', header: `Key ${apiKey}:${apiKey}` },
    { name: 'Key key only', header: `Key ${apiKey}` },
    { name: 'Bearer token', header: `Bearer ${apiKey}` },
    { name: 'API-Key header', header: apiKey, customHeader: 'X-API-Key' },
  ];

  for (const authFormat of authFormats) {
    console.log(`\nTrying auth format: ${authFormat.name}...`);
    
    const headers: any = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    
    if (authFormat.customHeader) {
      headers[authFormat.customHeader] = authFormat.header;
    } else {
      headers['Authorization'] = authFormat.header;
    }

    const httpClient = axios.create({
      baseURL: baseUrl,
      timeout: 30000,
      headers,
    });

    // Try a simple model endpoint (from docs: higgsfield-ai/soul/standard)
    const testModel = 'higgsfield-ai/soul/standard';
    
    try {
      // Try a minimal request
      const response = await httpClient.post(`/${testModel}`, {
        prompt: 'Test prompt',
        duration: 5,
      });

      console.log(`✅ Success with auth format: ${authFormat.name}`);
      console.log(`   Status: ${response.status}`);
      console.log(`   Response: ${JSON.stringify(response.data, null, 2)}`);
      
      if (response.data?.request_id) {
        console.log(`   Request ID: ${response.data.request_id}`);
        console.log(`   Status URL: ${response.data.status_url}`);
      }
      
      console.log('');
      console.log(`✅ Working authentication format: ${authFormat.name}`);
      console.log(`   Use this format in service: ${authFormat.header.substring(0, 30)}...`);
      return; // Success!
    } catch (error: any) {
      if (error.response) {
        console.log(`   Status: ${error.response.status}`);
        if (error.response.status === 401) {
          console.log(`   ❌ Invalid credentials`);
          // Continue to next auth format
        } else if (error.response.status === 400) {
          console.log(`   ⚠️  Bad request (but auth might be OK)`);
          console.log(`   Response: ${JSON.stringify(error.response.data, null, 2)}`);
          // This might mean auth worked but payload is wrong
          console.log(`   ✅ Authentication format may be correct: ${authFormat.name}`);
          return;
        } else {
          console.log(`   Response: ${JSON.stringify(error.response.data, null, 2)}`);
        }
      } else {
        console.log(`   Error: ${error.message}`);
      }
    }
  }

  console.log('');
  console.log('❌ None of the authentication formats worked');
  console.log('   Please check:');
  console.log('   1. API key is correct at: https://cloud.higgsfield.ai');
  console.log('   2. API key format (may need key:secret pair)');
  console.log('   3. API documentation: https://docs.higgsfield.ai/');

  console.log('');
  console.log('✅ Test completed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
