#!/usr/bin/env node

/**
 * Storage Service Test Script
 * Tests MinIO connection using the same configuration as StorageService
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

// Same configuration logic as config/configuration.ts
const endpoint = env.MINIO_ENDPOINT || 'localhost';
const port = env.MINIO_PORT ? parseInt(env.MINIO_PORT, 10) : 9000;
const accessKey = env.MINIO_ACCESS_KEY || 'minioadmin';
const secretKey = env.MINIO_SECRET_KEY || 'minioadmin';
const useSSL = env.MINIO_USE_SSL === 'true';
const bucket = env.MINIO_BUCKET_NAME || 'immostory';

console.log('🔧 Storage Service Configuration Test');
console.log('='.repeat(50));
console.log('Configuration (as parsed by NestJS):');
console.log(`  endpoint: "${endpoint}"`);
console.log(`  port: ${port} (type: ${typeof port})`);
console.log(`  useSSL: ${useSSL}`);
console.log(`  accessKey: "${accessKey}"`);
console.log(`  bucket: "${bucket}"`);
console.log('');

// Test 1: Create client with separate port parameter (current StorageService approach)
console.log('📋 Test 1: Current StorageService approach (port as separate param)');
try {
  const client1 = new Minio.Client({
    endPoint: endpoint,
    port: port,
    useSSL: useSSL,
    accessKey: accessKey,
    secretKey: secretKey,
  });
  console.log('✅ Client created');
  
  const exists1 = await client1.bucketExists(bucket);
  console.log(`✅ Bucket exists check: ${exists1}`);
  
  // Test upload
  const testKey = `test/storage-test-${Date.now()}.txt`;
  await client1.putObject(
    bucket,
    testKey,
    Buffer.from('Storage service test - ' + new Date().toISOString()),
    undefined,
    { 'Content-Type': 'text/plain' }
  );
  console.log(`✅ Upload successful: ${testKey}`);
  
  // List objects
  const objects = await new Promise((resolve, reject) => {
    const objs = [];
    const stream = client1.listObjects(bucket, 'test/', true);
    stream.on('data', (obj) => objs.push(obj));
    stream.on('end', () => resolve(objs));
    stream.on('error', reject);
  });
  console.log(`✅ Found ${objects.length} objects in test/ prefix`);
  
} catch (err) {
  console.error('❌ Failed:', err.message);
  console.error('Details:', err);
}

console.log('');
