/**
 * Hillewaere Vastgoed Extractor
 * Extracts listing data from hillewaere-vastgoed.be
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class HillewaereExtractor extends BaseExtractor {
  extract(): ScrapedListing {
    const $ = this.$;

    // Extract basic information
    const title = this.cleanText(
      $('.property-title, h1, .title').first().text() ||
      $('h1').first().text() ||
      $('title').first().text().split('|')[0]
    );

    const description = this.cleanText(
      $('.property-description, .description, .long-description').first().text() ||
      $('.description').first().text() ||
      $('meta[name="description"]').attr('content') || ''
    );

    const price = this.parsePrice(
      $('.property-price, .price, .price-tag').first().text() ||
      $('span:contains("€")').first().text() ||
      $('meta[property="og:image:price"]').attr('content') || undefined
    );

    const priceType = this.determinePriceType(this.url);

    // Property details
    const propertyType = this.cleanText($('.property-type, .type').first().text()) || 'apartment';
    const bedrooms = this.parseInt($('.bedrooms, .bedroom, .nr-of-bedrooms').first().text());
    const bathrooms = this.parseInt($('.bathrooms, .bathroom, .nr-of-bathrooms').first().text());
    const livingArea = this.parseArea($('.living-area, .surface, .area').first().text());
    const landArea = this.parseArea($('.land-area, .garden-area').first().text());
    const yearBuilt = this.parseInt($('.construction-year, .year-built').first().text());

    // Energy rating
    const energyRating = this.cleanText(
      $('.energy-rating, .epc, .epc-label').first().text() ||
      $('.epc').first().text() ||
      $('span:contains("EPC")').first().next().text() || ''
    );

    // Location
    const address = this.cleanText($('.property-address, .address').first().text());
    const city = this.cleanText(
      $('.property-city, .city, .locality').first().text() ||
      $('.city').first().text() ||
      $('span:contains("Locatie")').first().next().text() || ''
    );
    const postalCode = this.extractPostalCode(address, city);
    const province = this.extractProvince(city);

    // Images - Hillewaere uses specific paths for estate images
    const imgElements = this.extractImagesFromHtml([
      'img[src*="/estate/"]',
      'img[src*="/var/assets/model/"]',
      '.property-gallery img',
      '.gallery img',
      '.photos img',
      'img[property]'
    ]);

    // Also extract from meta tags (og:image)
    const metaImages = this.extractMetaImages();

    // Combine both sets
    const images = [...imgElements, ...metaImages];

    // Features
    const features = $('.property-features li, .features li, .amenities li')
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

  getSource(): 'hillewaere' {
    return 'hillewaere';
  }

  extractExternalId(): string {
    const urlParts = this.url.split('/').filter(Boolean);
    return urlParts[urlParts.length - 1] || urlParts[urlParts.length - 2] || 'unknown';
  }
}