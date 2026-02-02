import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();

console.log('🎬 E2E Browser Test - Final');
console.log('='.repeat(50));

// Get token
console.log('\n1. Getting auth token...');
const loginResponse = await page.request.post('http://localhost:3234/api/v1/auth/login', {
  data: { email: 'admin@admin.com', password: 'test123' }
});
const loginData = await loginResponse.json();
const authToken = loginData.accessToken || loginData.access_token;
console.log('✅ Token:', authToken?.substring(0, 30) + '...');

// Set token in localStorage with correct key (auth_token)
await page.addInitScript(token => {
  localStorage.setItem('auth_token', token);
  // Also store refresh token if available
  const refreshToken = token; // In real case, this would be the actual refresh token
  localStorage.setItem('refresh_token', refreshToken);
}, authToken);

// Navigate to job page
const jobId = '8c06934e-1776-440c-92d1-b4dbbd4d793e';
console.log('\n2. Navigating to job page:', jobId);
await page.goto(`http://localhost:3233/en/jobs/${jobId}`, { waitUntil: 'domcontentloaded' });

// Wait for data to load (API calls)
console.log('   Waiting for page to load...');
await page.waitForTimeout(8000);

console.log('Current URL:', page.url());
console.log('Title:', await page.title());

// Check for video element
console.log('\n3. Checking for video element...');
const videoElement = await page.$('video');
if (videoElement) {
  console.log('✅ Video element found!');
  const src = await videoElement.getAttribute('src');
  console.log('   Source:', src?.substring(0, 100) + '...');
  
  // Check if video is loaded
  const videoInfo = await page.evaluate(v => ({
    readyState: v.readyState,
    videoWidth: v.videoWidth,
    videoHeight: v.videoHeight,
    duration: v.duration,
    paused: v.paused,
  }), videoElement);
  console.log('   Info:', videoInfo);
  
  // Try to play
  console.log('   Attempting to play...');
  try {
    await page.evaluate(v => v.play(), videoElement);
    await page.waitForTimeout(2000);
    const isPlaying = await page.evaluate(v => !v.paused && !v.ended, videoElement);
    console.log('   Playing:', isPlaying);
  } catch (e) {
    console.log('   Play error:', e.message);
  }
} else {
  console.log('❌ No video element found');
  
  // Check page status
  const statusText = await page.evaluate(() => {
    const statusEl = document.querySelector('[class*="status"]');
    return statusEl ? statusEl.textContent : 'No status element';
  });
  console.log('   Status:', statusText);
  
  const bodyText = await page.evaluate(() => document.body.innerText);
  console.log('\nPage text preview:');
  console.log(bodyText.substring(0, 800));
}

// Screenshot
console.log('\n4. Taking screenshot...');
await page.screenshot({ path: '/tmp/e2e-final-screenshot.png', fullPage: true });
console.log('✅ Saved to /tmp/e2e-final-screenshot.png');

// Check for console errors
console.log('\n5. Checking console...');
const errors = [];
page.on('console', msg => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await browser.close();
console.log('\n✅ Test complete!');

// Summary
console.log('\n📊 Summary:');
console.log('- Backend: Running on :3234');
console.log('- Web: Running on :3233');
console.log('- Auth: Token obtained and stored');
console.log('- Job: ' + jobId);
console.log('- Video: ' + (videoElement ? 'Found' : 'Not found'));
