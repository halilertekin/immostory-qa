import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: false });
const page = await browser.newContext().then(c => c.newPage());

console.log('Navigating to login page...');
await page.goto('http://localhost:3233/en/auth/login');
await page.waitForLoadState('networkidle');

console.log('Page URL:', page.url());
console.log('Page title:', await page.title());

console.log('\nAll input elements:');
const inputs = await page.$$('input');
console.log(`Found ${inputs.length} inputs`);
for (const input of inputs) {
  const type = await input.getAttribute('type');
  const name = await input.getAttribute('name');
  const id = await input.getAttribute('id');
  const placeholder = await input.getAttribute('placeholder');
  console.log(`  - type=${type}, name=${name}, id=${id}, placeholder=${placeholder}`);
}

console.log('\nAll buttons:');
const buttons = await page.$$('button');
console.log(`Found ${buttons.length} buttons`);
for (const button of buttons) {
  const text = await button.textContent();
  const type = await button.getAttribute('type');
  console.log(`  - text="${text?.trim()}", type=${type}`);
}

await page.screenshot({ path: '/tmp/login-page.png' });
console.log('\nScreenshot saved to /tmp/login-page.png');

await browser.close();
