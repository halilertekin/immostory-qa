import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';

puppeteer.use(StealthPlugin());

const args = process.argv.slice(2).filter((a) => a && a !== '--');
const url = args.find((a) => a.startsWith('http://') || a.startsWith('https://')) || process.env.URL;
if (!url) {
  // eslint-disable-next-line no-console
  console.error('Usage: pnpm smoke:scrape:headed -- <url>  (or set URL env var)');
  process.exit(1);
}

const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || undefined;
const slowMo = Number.parseInt(process.env.PUPPETEER_SLOW_MO || '60', 10);
const keepOpenMs = Number.parseInt(process.env.KEEP_OPEN_MS || '120000', 10);

const run = async () => {
  const browser = await puppeteer.launch({
    headless: false,
    executablePath,
    defaultViewport: null,
    slowMo,
    args: ['--start-maximized'],
  });

  const page = await browser.newPage();

  page.on('console', (msg) => {
    // eslint-disable-next-line no-console
    console.log(`[browser:${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    // eslint-disable-next-line no-console
    console.log(`[browser:pageerror] ${err.message}`);
  });
  page.on('requestfailed', (req) => {
    // eslint-disable-next-line no-console
    console.log(`[browser:requestfailed] ${req.url()} ${req.failure()?.errorText || ''}`);
  });

  // eslint-disable-next-line no-console
  console.log(`Opening (headful): ${url}`);

  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

  const title = await page.title();
  // eslint-disable-next-line no-console
  console.log(`Title: ${title}`);

  // eslint-disable-next-line no-console
  console.log(`Keeping browser open for ${keepOpenMs}ms (close the window to stop earlier).`);

  const closePromise = new Promise<void>((resolve) => {
    browser.on('disconnected', () => resolve());
  });

  await Promise.race([
    closePromise,
    new Promise<void>((resolve) => setTimeout(resolve, keepOpenMs)),
  ]);

  if (browser.connected()) {
    await browser.close();
  }
};

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});

