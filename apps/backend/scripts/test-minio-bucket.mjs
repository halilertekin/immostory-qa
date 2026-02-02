#!/usr/bin/env node

/**
 * MinIO Bucket Test Script
 * Tests bucket existence and creates if needed
 */

import { S3Client, ListBucketsCommand, CreateBucketCommand, PutObjectCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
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

const client = new S3Client({
  endpoint: `https://${env.MINIO_ENDPOINT}:${env.MINIO_PORT}`,
  region: 'us-east-1',
  credentials: {
    accessKeyId: env.MINIO_ACCESS_KEY,
    secretAccessKey: env.MINIO_SECRET_KEY,
  },
  forcePathStyle: true,
});

const bucketName = env.MINIO_BUCKET_NAME;

console.log('🪣 MinIO Bucket Test');
console.log('='.repeat(50));
console.log(`Endpoint: https://${env.MINIO_ENDPOINT}:${env.MINIO_PORT}`);
console.log(`Bucket: ${bucketName}`);
console.log(`Access Key: ${env.MINIO_ACCESS_KEY}`);
console.log('');

// Test 1: List all buckets
console.log('📋 Test 1: List all buckets');
try {
  const listResult = await client.send(new ListBucketsCommand({}));
  console.log('✅ Success! Found buckets:');
  listResult.Buckets?.forEach(b => {
    console.log(`   - ${b.Name} (created: ${b.CreationDate})`);
  });
  
  const bucketExists = listResult.Buckets?.some(b => b.Name === bucketName);
  if (bucketExists) {
    console.log(`\n✅ Bucket '${bucketName}' exists!`);
  } else {
    console.log(`\n⚠️  Bucket '${bucketName}' does NOT exist!`);
    console.log('Creating bucket...');
    
    try {
      await client.send(new CreateBucketCommand({ Bucket: bucketName }));
      console.log(`✅ Created bucket '${bucketName}'`);
    } catch (err) {
      console.error(`❌ Failed to create bucket:`, err.message);
    }
  }
} catch (err) {
  console.error('❌ Failed to list buckets:', err.message);
  console.error('Details:', err);
}

console.log('\n');

// Test 2: Head bucket (check if accessible)
console.log('📋 Test 2: Check bucket accessibility (HEAD)');
try {
  await client.send(new HeadBucketCommand({ Bucket: bucketName }));
  console.log(`✅ Bucket '${bucketName}' is accessible!`);
} catch (err) {
  console.error(`❌ Bucket '${bucketName}' NOT accessible:`, err.message);
  console.error('Details:', err);
}

console.log('\n');

// Test 3: Upload test file
console.log('📋 Test 3: Upload test file');
const testKey = `test/connection-test-${Date.now()}.txt`;
try {
  await client.send(new PutObjectCommand({
    Bucket: bucketName,
    Key: testKey,
    Body: 'MinIO connection test - ' + new Date().toISOString(),
    ContentType: 'text/plain',
  }));
  console.log(`✅ Successfully uploaded test file: ${testKey}`);
} catch (err) {
  console.error('❌ Failed to upload test file:', err.message);
  console.error('Details:', err);
}

console.log('\n✅ Tests complete!');
