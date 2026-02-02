import puppeteer from 'puppeteer';
import { writeFileSync } from 'node:fs';

const targets = [
  { name: 'immoweb', url: 'https://www.immoweb.be/nl/zoekertje/huis/te-koop/mol/2400/21304045' },
  { name: 'zimmo', url: 'https://www.zimmo.be/nl/lubbeek-3210/te-koop/huis/LK114/' },
  { name: 'immoscoop', url: 'https://www.immoscoop.be/te-koop/2500-lier/1043843' },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const run = async () => {
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  for (const target of targets) {
    const page = await browser.newPage();
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    );
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'nl-BE,nl;q=0.9,en;q=0.8' });
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(target.url, { waitUntil: 'networkidle2', timeout: 30000 });
    await sleep(2000);
    const html = await page.content();
    await page.close();

    const outPath = `/tmp/${target.name}.html`;
    writeFileSync(outPath, html, 'utf8');
    console.log(`${target.name}: ${outPath} (${html.length} chars)`);
  }

  await browser.close();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
