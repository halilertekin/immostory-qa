/**
 * Heylen Vastgoed Extractor
 * Extracts listing data from heylenvastgoed.be
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class HeylenExtractor extends BaseExtractor {
  extract(): ScrapedListing {
    const $ = this.$;

    // Extract basic information
    const title = this.cleanText(
      $('.property-title, h1, .title, .object-title').first().text() ||
      $('h1').first().text() ||
      $('.title').first().text() ||
      $('meta[property="og:title"]').attr('content') || ''
    );

    const description = this.cleanText(
      $('.property-description, .description, .object-description').first().text() ||
      $('.description').first().text() ||
      $('meta[name="description"]').attr('content') ||
      $('meta[property="og:description"]').attr('content') || ''
    );

    const price = this.parsePrice(
      $('.property-price, .price, .price-tag, .object-price').first().text() ||
      $('span:contains("€")').first().text() ||
      $('meta[property="og:image:price"]').attr('content') || undefined
    );

    const priceType = this.determinePriceType(this.url);

    // Property details
    const propertyType = this.cleanText($('.property-type, .type, .object-type').first().text()) || 'apartment';
    const bedrooms = this.parseInt($('.bedrooms, .bedroom, .nr-of-bedrooms, .slaapkamers').first().text());
    const bathrooms = this.parseInt($('.bathrooms, .bathroom, .nr-of-bathrooms, .badkamers').first().text());
    const livingArea = this.parseArea($('.living-area, .surface, .area, .woonoppervlakte').first().text());
    const landArea = this.parseArea($('.land-area, .garden-area, .tuinoppervlakte').first().text());
    const yearBuilt = this.parseInt($('.construction-year, .year-built, .bouwjaar').first().text());

    // Energy rating
    const energyRating = this.cleanText(
      $('.energy-rating, .epc, .epc-label, .energielabel').first().text() ||
      $('.epc').first().text() ||
      $('span:contains("EPC")').first().next().text() ||
      $('.energielabel').first().text() || ''
    );

    // Location
    const address = this.cleanText($('.property-address, .address, .object-address').first().text());
    const city = this.cleanText(
      $('.property-city, .city, .locality, .plaats').first().text() ||
      $('.city').first().text() ||
      $('span:contains("Locatie")').first().next().text() ||
      $('span:contains("Gemeente")').first().next().text() || ''
    );
    const postalCode = this.extractPostalCode(address, city);
    const province = this.extractProvince(city);

    // Images - expanded selectors for Heylen
    const images = this.extractImagesFromHtml([
      '.property-gallery img',
      '.gallery img',
      '.photos img',
      '.object-gallery img',
      'img[property]',
      '.owl-carousel img',
      '.carousel img',
      '.slider img',
      '.flexslider img',
      '.main-image img',
      '.property-image img',
      '.object-photo img',
      '.media-gallery img',
      '.image-container img',
      '.photo-gallery img',
      'a[data-fancybox] img',
      'a[rel="gallery"] img',
    ]);

    // Features
    const features = $('.property-features li, .features li, .amenities li, .kenmerken li')
      .map((_, el) => this.cleanText($(el).text()))
      .get()
      .filter((text) => text.length > 0);

    // External ID
    const externalId = this.extractExternalId();

    return {
      externalId,
      source: this.getSource(),
      sourceUrl: this.url,
      title,
      description,
      price,
      priceType,
      propertyType,
      bedrooms,
      bathrooms,
      livingArea,
      landArea,
      yearBuilt,
      energyRating,
      address,
      city,
      postalCode,
      province,
      country: 'Belgium',
      images,
      features,
      rawData: { html: this.html.substring(0, 5000) },
      scrapedAt: new Date(),
    };
  }

  getSource(): 'heylen' {
    return 'heylen';
  }

  extractExternalId(): string {
    const urlParts = this.url.split('/').filter(Boolean);
    return urlParts[urlParts.length - 1] || urlParts[urlParts.length - 2] || 'unknown';
  }
}
