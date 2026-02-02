import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: false });
const page = await browser.newContext().then(c => c.newPage());

console.log('Test 1: Homepage');
await page.goto('http://localhost:3233/en', { waitUntil: 'networkidle' });
console.log('✅ Homepage loaded');
console.log('Title:', await page.title());

console.log('\nTest 2: Jobs page (should redirect to login if not auth)');
await page.goto('http://localhost:3233/en/jobs', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000); // Wait for compilation
console.log('Current URL:', page.url());

console.log('\nTest 3: Check for existing job (with video)');
const jobId = '8c06934e-1776-440c-92d1-b4dbbd4d793e';
await page.goto(`http://localhost:3233/en/jobs/${jobId}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(5000); // Wait for page to compile
console.log('Job page URL:', page.url());

// Check for video
const videoElements = await page.$$('video');
console.log(`Video elements found: ${videoElements.length}`);

if (videoElements.length > 0) {
  const video = videoElements[0];
  const src = await video.getAttribute('src');
  console.log('Video src:', src?.substring(0, 100) || 'no src');
  
  const info = await page.evaluate(v => ({
    readyState: v.readyState,
    paused: v.paused,
    duration: v.duration,
  }), video);
  console.log('Video info:', info);
}

await page.screenshot({ path: '/tmp/e2e-job-page.png', fullPage: true });
console.log('\nScreenshot saved to /tmp/e2e-job-page.png');

await browser.close();
console.log('\n✅ Tests complete!');
