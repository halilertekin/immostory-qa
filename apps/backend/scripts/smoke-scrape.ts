import 'dotenv/config';
import { ScraperService } from '../src/modules/scraper/scraper.service';
import { ProxyRotationService } from '../src/modules/scraper/proxy-rotation.service';
import { CaptchaSolvingService } from '../src/modules/scraper/captcha-solving.service';
import { ApifyService } from '../src/modules/scraper/apify.service';
import { BrightDataSdkService } from '../src/modules/scraper/brightdata-sdk.service';

const defaultTargets = [
  'https://www.immoweb.be/nl/zoekertje/huis/te-koop/mol/2400/21304045',
  'https://www.zimmo.be/nl/lubbeek-3210/te-koop/huis/LK114/',
  'https://www.immoscoop.be/te-koop/2500-lier/1043843',
];

const run = async () => {
  const args = process.argv.slice(2).filter((a) => a && a !== '--');
  const targets = args.length > 0 ? args : defaultTargets;

  const scraper = new ScraperService(
    new ProxyRotationService(),
    new CaptchaSolvingService(),
    new ApifyService(),
    new BrightDataSdkService(),
  );

  for (const url of targets) {
    try {
      const listing = await scraper.scrape(url);
      const summary = {
        source: listing.source,
        externalId: listing.externalId,
        title: listing.title,
        price: listing.price,
        priceType: listing.priceType,
        bedrooms: listing.bedrooms,
        bathrooms: listing.bathrooms,
        livingArea: listing.livingArea,
        landArea: listing.landArea,
        energyRating: listing.energyRating,
        address: listing.address,
        city: listing.city,
        postalCode: listing.postalCode,
        images: listing.images?.length || 0,
        features: listing.features?.length || 0,
        detailsSections: listing.details ? Object.keys(listing.details) : [],
        detailsCount: listing.details
          ? Object.values(listing.details).reduce((acc, section) => acc + Object.keys(section).length, 0)
          : 0,
      };

      console.log('---');
      console.log(url);
      console.log(JSON.stringify(summary, null, 2));
    } catch (error) {
      console.error('---');
      console.error(url);
      console.error(error);
    }
  }

  await scraper.onModuleDestroy();
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
