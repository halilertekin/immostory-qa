#!/usr/bin/env node

/**
 * Presigned URL Test Script
 * Tests presigned URL generation and video access
 */

import * as Minio from 'minio';
import { readFileSync } from 'fs';
import { join } from 'path';

const envPath = join(process.cwd(), '.env');
const envContent = readFileSync(envPath, 'utf-8');

// Parse .env file
const env = {};
envContent.split('\n').forEach(line => {
  const [key, ...valueParts] = line.split('=');
  if (key && valueParts.length > 0) {
    env[key.trim()] = valueParts.join('=').trim();
  }
});

const endpoint = env.MINIO_ENDPOINT || 'localhost';
const port = parseInt(env.MINIO_PORT, 10) || 9000;
const accessKey = env.MINIO_ACCESS_KEY || 'minioadmin';
const secretKey = env.MINIO_SECRET_KEY || 'minioadmin';
const useSSL = env.MINIO_USE_SSL === 'true';
const bucket = env.MINIO_BUCKET_NAME || 'immostory';

const client = new Minio.Client({
  endPoint: endpoint,
  port: port,
  useSSL: useSSL,
  accessKey: accessKey,
  secretKey: secretKey,
});

console.log('🔗 Presigned URL Test');
console.log('='.repeat(50));
console.log('');

// Use the jobId from E2E test
const jobId = '1769348696790';
const videoKey = `videos/${jobId}/output.mp4`;

console.log(`📋 Testing presigned URL for: ${videoKey}`);

try {
  // Check if video exists
  console.log('\n1. Checking if video exists...');
  const stat = await client.statObject(bucket, videoKey);
  console.log(`✅ Video exists! Size: ${stat.size} bytes`);
  
  // Generate presigned URL (24 hours)
  console.log('\n2. Generating presigned URL (24h TTL)...');
  const url = await client.presignedGetObject(bucket, videoKey, 86400);
  console.log(`✅ Presigned URL generated:`);
  console.log(`   ${url.substring(0, 100)}...`);
  
  // Test the URL with curl
  console.log('\n3. Testing URL accessibility...');
  const { execSync } = await import('child_process');
  const response = execSync(`curl -sI "${url}"`, { encoding: 'utf-8' });
  const headers = response.split('\n').filter(h => h.trim());
  console.log('Response headers:');
  headers.slice(0, 10).forEach(h => console.log(`   ${h}`));
  
  // Check for video files in bucket
  console.log('\n4. Listing all video files in bucket...');
  const objects = await new Promise((resolve, reject) => {
    const objs = [];
    const stream = client.listObjects(bucket, 'videos/', true);
    stream.on('data', (obj) => objs.push(obj));
    stream.on('end', () => resolve(objs));
    stream.on('error', reject);
  });
  console.log(`Found ${objects.length} video objects:`);
  objects.slice(0, 10).forEach(obj => {
    console.log(`   - ${obj.name} (${Math.round(obj.size / 1024)}KB)`);
  });
  
} catch (err) {
  console.error('❌ Error:', err.message);
  if (err.code === 'NotFound') {
    console.error('   The video file was not found in MinIO!');
    console.error(`   Key: ${videoKey}`);
    console.error(`   Bucket: ${bucket}`);
  }
}

console.log('\n✅ Test complete!');
