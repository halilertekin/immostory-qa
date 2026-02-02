/**
 * Higgsfield.ai API Smoke Test
 * Tests API key validity and basic functionality
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import axios from 'axios';

// Load environment variables
const envPath = path.resolve(process.cwd(), '.env');
dotenv.config({ path: envPath });

// Try multiple possible base URLs (based on documentation)
// Official docs: https://platform.higgsfield.ai
const possibleBaseUrls = [
  'https://platform.higgsfield.ai', // Official base URL from docs
  process.env.HIGGSFIELD_API_BASE_URL || 'https://api.higgsfield.ai/v1',
  'https://videogenapi.com/api/v1',
  'https://api.higgsfield.ai/v1',
  'https://cloud.higgsfield.ai/api/v1',
];

const apiKey = process.env.HIGGSFIELD_API_KEY || '';

if (!apiKey) {
  console.error('❌ HIGGSFIELD_API_KEY missing in .env file');
  process.exit(1);
}

console.log('🔍 Testing Higgsfield.ai API...');
console.log(`API Key: ${apiKey.substring(0, 8)}...${apiKey.substring(apiKey.length - 4)}`);
console.log('');

async function main() {
  let workingBaseUrl: string | null = null;
  let httpClient: any = null;
  let workingAuthFormat: string | null = null;

  // Test different base URLs
  console.log('Test 1: Finding Correct Base URL & Auth Format');
  console.log('----------------------------------------');
  
  for (const baseUrl of possibleBaseUrls) {
    console.log(`Trying: ${baseUrl}...`);
    
    // Try both authentication formats (docs show "Key" format)
    const authFormats = [
      `Key ${apiKey}:${apiKey}`, // Higgsfield Key format (key:secret) - from docs
      `Key ${apiKey}`, // Just Key format
      `Bearer ${apiKey}`, // Standard Bearer token
    ];

    for (const authHeader of authFormats) {
      const testClient = axios.create({
        baseURL: baseUrl,
        timeout: 10000, // Shorter timeout for testing
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json',
        },
      });

      // Try a simple endpoint to test connectivity
      // Based on docs, endpoints are model-based: /{model_id}
      // But we can try common endpoints first
      const testEndpoints = ['/user', '/account', '/models', '/avatars', '/'];
      
      for (const endpoint of testEndpoints) {
        try {
          const res = await testClient.get(endpoint);
          console.log(`✅ Found working configuration!`);
          console.log(`   Base URL: ${baseUrl}`);
          console.log(`   Endpoint: ${endpoint}`);
          console.log(`   Auth format: ${authHeader.substring(0, 30)}...`);
          console.log(`   Response status: ${res.status}`);
          if (res.data) {
            const dataPreview = JSON.stringify(res.data).substring(0, 200);
            console.log(`   Response preview: ${dataPreview}...`);
          }
          workingBaseUrl = baseUrl;
          httpClient = testClient;
          workingAuthFormat = authHeader;
          break;
        } catch (error: any) {
          if (error.response) {
            // If we get 401, the URL is correct but auth failed
            if (error.response.status === 401) {
              console.log(`   ⚠️  ${endpoint}: Authentication failed (401)`);
              console.log(`      Auth format: ${authHeader.substring(0, 30)}...`);
              console.log(`      Response: ${JSON.stringify(error.response.data, null, 2)}`);
              // Continue trying other auth formats
              continue;
            } else if (error.response.status === 404) {
              // 404 means URL is reachable but endpoint doesn't exist
              // This is actually good - means server is responding
              console.log(`   ℹ️  ${endpoint}: Not found (404) - server is reachable`);
              // Don't break, try other endpoints
              continue;
            } else if (error.response.status >= 200 && error.response.status < 500) {
              // Any 2xx-4xx means the server responded
              console.log(`✅ Base URL is reachable: ${baseUrl}`);
              console.log(`   Response status: ${error.response.status}`);
              workingBaseUrl = baseUrl;
              httpClient = testClient;
              workingAuthFormat = authHeader;
              break;
            }
          } else if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
            // Connection failed, try next URL
            console.log(`   ❌ Connection failed: ${error.code}`);
            break;
          }
        }
      }
      
      if (workingBaseUrl) break;
    }
    
    if (workingBaseUrl) break;
  }

  if (!workingBaseUrl || !httpClient) {
    console.log('');
    console.log('❌ Could not connect to any Higgsfield API endpoint');
    console.log('');
    console.log('Possible issues:');
    console.log('  1. API key may be invalid');
    console.log('  2. Network connectivity problem');
    console.log('  3. Base URL may have changed');
    console.log('  4. Authentication format may be different');
    console.log('');
    console.log('Please check:');
    console.log('  - API key at: https://cloud.higgsfield.ai');
    console.log('  - Documentation: https://docs.higgsfield.ai/');
    console.log('  - Base URL in .env file');
    process.exit(1);
  }

  console.log('');
  console.log('Test 2: API Key Validation');
  console.log('----------------------------------------');
  
  try {
    // Try to get user info or models list
    const testEndpoints = ['/user', '/account', '/models', '/avatars'];
    
    for (const endpoint of testEndpoints) {
      try {
        const res = await httpClient.get(endpoint);
        console.log(`✅ ${endpoint}: OK (${res.status})`);
        if (res.data) {
          if (Array.isArray(res.data)) {
            console.log(`   Found ${res.data.length} items`);
            if (res.data.length > 0) {
              console.log(`   Sample: ${JSON.stringify(res.data[0], null, 2)}`);
            }
          } else if (res.data.avatars && Array.isArray(res.data.avatars)) {
            console.log(`   Found ${res.data.avatars.length} avatars`);
          } else {
            const dataKeys = Object.keys(res.data);
            console.log(`   Response keys: ${dataKeys.join(', ')}`);
            if (dataKeys.length > 0) {
              const sampleValue = res.data[dataKeys[0]];
              console.log(`   Sample value: ${JSON.stringify(sampleValue).substring(0, 100)}`);
            }
          }
        }
        break; // If one works, we're good
      } catch (error: any) {
        if (error.response?.status === 401) {
          console.log(`❌ ${endpoint}: Authentication failed (401)`);
          console.log(`   Response: ${JSON.stringify(error.response.data, null, 2)}`);
          console.log('');
          console.log('⚠️  API key appears to be invalid or expired');
          console.log('   Please check your API key at: https://cloud.higgsfield.ai');
          process.exit(1);
        } else if (error.response?.status === 404) {
          console.log(`⚠️  ${endpoint}: Not found (404)`);
        } else if (error.response) {
          console.log(`⚠️  ${endpoint}: ${error.response.status} - ${error.response.statusText}`);
        } else {
          console.log(`⚠️  ${endpoint}: ${error.message}`);
        }
      }
    }

    // Test 3: Check API key format
    console.log('');
    console.log('Test 3: API Key Format Check');
    console.log('----------------------------------------');
    
    // Higgsfield API keys are typically UUIDs
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (uuidPattern.test(apiKey)) {
      console.log('✅ API Key format: Valid UUID format');
    } else {
      console.log('⚠️  API Key format: Does not match UUID pattern');
      console.log('   (This may be normal if Higgsfield uses different key format)');
    }

    console.log('');
    console.log('✅ Higgsfield API key test completed');
    console.log('');
    console.log('Summary:');
    console.log(`  Base URL: ${workingBaseUrl}`);
    console.log(`  Auth Format: ${workingAuthFormat?.substring(0, 30)}...`);
    console.log('');
    console.log('Note: If all endpoints returned 404, the API structure may have changed.');
    console.log('Please check https://docs.higgsfield.ai/ for the latest endpoint documentation.');

  } catch (error: any) {
    console.error('');
    console.error('❌ Test failed with error:');
    if (error.response) {
      console.error(`   Status: ${error.response.status}`);
      console.error(`   Data: ${JSON.stringify(error.response.data, null, 2)}`);
    } else {
      console.error(`   Message: ${error.message}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
