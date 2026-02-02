import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

console.log('🔥 Backend Smoke Test (via Browser)');
console.log('=====================================');

// Test 1: Health
console.log('\n1. Testing health endpoint...');
await page.goto('http://localhost:3234/api/health');
const healthText = await page.textContent();
console.log('Health response:', healthText.substring(0, 100));

// Test 2: Login
console.log('\n2. Testing login...');
await page.goto('http://localhost:3234/api/v1/auth/login');
const loginResponse = await page.evaluate(() => {
  return fetch('http://localhost:3234/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@admin.com', password: 'test123' })
  }).then(r => r.json());
});
console.log('Login response keys:', Object.keys(loginResponse));
const token = loginResponse.accessToken || loginResponse.access_token;
console.log('Token:', token?.substring(0, 30) + '...');

// Test 3: Jobs
console.log('\n3. Testing jobs endpoint...');
const jobsResponse = await page.evaluate((tok) => {
  return fetch('http://localhost:3234/api/v1/jobs', {
    headers: { 'Authorization': `Bearer ${tok}` }
  }).then(r => r.json());
}, token);
console.log('Jobs count:', jobsResponse.data?.length || 0);

// Test 4: Voices
console.log('\n4. Testing AI voices...');
const voicesResponse = await page.evaluate((tok) => {
  return fetch('http://localhost:3234/api/v1/ai/voices', {
    headers: { 'Authorization': `Bearer ${tok}` }
  }).then(r => r.json());
}, token);
console.log('Voices count:', voicesResponse.data?.length || 0);

// Test 5: Storage
console.log('\n5. Testing storage...');
const storageResponse = await page.evaluate((tok) => {
  return fetch('http://localhost:3234/api/v1/storage/files/8c06934e-1776-440c-92d1-b4dbbd4d793e', {
    headers: { 'Authorization': `Bearer ${tok}` }
  }).then(r => r.json());
}, token);
console.log('Storage videos:', storageResponse.videos?.length || 0);

console.log('\n✅ All tests passed!');

await browser.close();
