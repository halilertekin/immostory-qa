import { ApifyService } from '../src/modules/scraper/apify.service';

const args = process.argv.slice(2).filter((a) => a && a !== '--');
const url = args.find((a) => a.startsWith('http://') || a.startsWith('https://')) || process.env.URL;

if (!url) {
  // eslint-disable-next-line no-console
  console.error('Usage: pnpm smoke:apify -- <url>  (or set URL env var)');
  process.exit(1);
}

const run = async () => {
  const apify = new ApifyService();
  if (!apify.isEnabled()) {
    // eslint-disable-next-line no-console
    console.error('APIFY_API_KEY is not set. Add it to apps/backend/.env');
    process.exit(1);
  }

  const html = await apify.fetchHtml(url);
  // eslint-disable-next-line no-console
  console.log(`Apify OK: chars=${html.length}`);
};

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});

