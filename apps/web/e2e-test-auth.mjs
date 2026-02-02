import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();

// Setup API response interceptor to store token
let authToken = null;
page.on('response', async (response) => {
  const url = response.url();
  if (url.includes('/auth/login')) {
    try {
      const data = await response.json();
      authToken = data.accessToken || data.access_token;
      console.log('Got auth token:', authToken?.substring(0, 20) + '...');
    } catch (e) {}
  }
});

console.log('Test 1: Login via API');
const loginResponse = await page.request.post('http://localhost:3234/api/v1/auth/login', {
  data: {
    email: 'admin@admin.com',
    password: 'test123'
  }
});
const loginData = await loginResponse.json();
authToken = loginData.accessToken || loginData.access_token;
console.log('Token:', authToken?.substring(0, 30) + '...');

// Set token in localStorage
console.log('\nTest 2: Navigate to jobs page with auth');
await page.addInitScript(token => {
  localStorage.setItem('token', token);
  // Also set as cookie
  document.cookie = `token=${token}; path=/`;
}, authToken);

await page.goto('http://localhost:3233/en/jobs', { waitUntil: 'networkidle' });
console.log('Jobs page URL:', page.url());

console.log('\nTest 3: Navigate to existing job');
const jobId = '8c06934e-1776-440c-92d1-b4dbbd4d793e';
await page.goto(`http://localhost:3233/en/jobs/${jobId}`, { waitUntil: 'domcontentloaded' });

// Wait for page to load and API calls
await page.waitForTimeout(5000);

console.log('Job page URL:', page.url());
console.log('Page title:', await page.title());

// Check page content
const hasVideo = await page.$('video') !== null;
console.log('Has video element:', hasVideo);

if (!hasVideo) {
  console.log('\nChecking page content for status...');
  const statusElement = await page.$('[class*="status"]');
  if (statusElement) {
    const statusText = await statusElement.textContent();
    console.log('Status text:', statusText);
  }
  
  // Check for processing/completed indicators
  const hasCompletedClass = await page.evaluate(() => {
    return document.body.classList.contains('completed') || 
           document.body.textContent.includes('completed') ||
           document.body.textContent.includes('Completed');
  });
  console.log('Has completed indicator:', hasCompletedClass);
  
  const bodyText = await page.evaluate(() => document.body.innerText);
  console.log('Page text preview:', bodyText.substring(0, 500));
}

// Screenshot
await page.screenshot({ path: '/tmp/e2e-job-auth.png', fullPage: true });
console.log('\nScreenshot saved to /tmp/e2e-job-auth.png');

// Check console for errors
const logs = [];
page.on('console', msg => logs.push({ type: msg.type(), text: msg.text() }));
await page.waitForTimeout(2000);

const errorLogs = logs.filter(l => l.type === 'error');
if (errorLogs.length > 0) {
  console.log('\nConsole errors:');
  errorLogs.slice(0, 5).forEach(l => console.log('  -', l.text));
}

await browser.close();
console.log('\n✅ Test complete!');
