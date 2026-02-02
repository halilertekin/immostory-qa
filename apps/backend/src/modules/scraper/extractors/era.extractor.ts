/**
 * ERA Belgium Extractor
 * Extracts listing data from era.be
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class EraExtractor extends BaseExtractor {
  extract(): ScrapedListing {
    const $ = this.$;

    // ERA.be typically uses JSON-LD structured data
    const jsonLd = this.extractJsonLd();
    const residence = jsonLd.find((entry) => this.hasType(entry, 'Residence')) || {};
    const listing = jsonLd.find((entry) => this.hasType(entry, 'RealEstateListing')) || {};
    const offer = jsonLd.find((entry) => this.hasType(entry, 'Offer')) || {};

    // Title from multiple sources
    const title = this.cleanText(
      $('h1').first().text() ||
      $('meta[property="og:title"]').attr('content') ||
      residence.name ||
      listing.name ||
      $('.property-title, .title').first().text() ||
      'Untitled Property'
    );

    // Description
    const description = this.cleanText(
      $('meta[name="description"]').attr('content') ||
      $('meta[property="og:description"]').attr('content') ||
      $('.property-description, .description, .object-description').first().text() ||
      residence.description ||
      listing.description ||
      ''
    );

    // Price extraction
    const priceText =
      this.cleanText($('.pub-price__value, .detail--price, .price').first().text()) ||
      $('tr:contains("Prijs") td.kenmerk').first().text() ||
      String(offer?.price || listing?.offers?.[0]?.price || offer?.offers?.price || '');

    const price = this.parsePrice(priceText);

    // Property type
    const rawType = String(residence['@type'] || listing['@type'] || '');
    const propertyType = this.normalizePropertyType(rawType, title);

    // Extract numeric values
    const toNumber = (value?: string | number) => {
      if (!value) return undefined;
      const normalized = String(value).replace(/[^\d.,]/g, '').replace('.', '').replace(',', '.');
      const num = Number(normalized);
      return Number.isNaN(num) ? undefined : num;
    };

    // Get additional properties from JSON-LD
    const additional = Array.isArray(residence.additionalProperty)
      ? residence.additionalProperty
      : [];

    const getAdditional = (label: string) =>
      additional.find((item: any) =>
        String(item?.name || '').toLowerCase().includes(label.toLowerCase())
      )?.value;

    // Property details
    const livingArea = toNumber(getAdditional('Bewoonbare') || residence.floorSize);
    const landArea = toNumber(getAdditional('Perceel') || getAdditional('Tuin') || residence.lotSize);
    const bedrooms = toNumber(getAdditional('Slaapkamers') || residence.numberOfRooms);
    const bathrooms = toNumber(getAdditional('Badkamers'));
    const yearBuilt = toNumber(residence.yearBuilt);

    // Address from JSON-LD or DOM
    const addressData = residence?.geo?.address || listing?.geo?.address || {};
    const address = this.cleanText(
      addressData.streetAddress ||
      $('.property-address, .address').first().text() ||
      ''
    );
    const postalCode = this.cleanText(
      addressData.postalCode ||
      $('span:contains("Postcode")').first().next().text() ||
      ''
    );
    const city = this.cleanText(
      addressData.addressLocality ||
      addressData.addressRegion ||
      $('.property-city, .city').first().text() ||
      $('span:contains("Gemeente")').first().next().text() ||
      ''
    );

    // Energy rating
    const energyRating = this.cleanText(
      $('.energy-rating, .epc, .epc-label, .energielabel').first().text() ||
      residence.energyRating ||
      residence.certificates?.[0]?.rating ||
      ''
    );

    // Images from multiple sources
    const images = this.extractImagesFromMultipleSources(residence, listing, offer);

    // Features
    const features = $('.property-features li, .features li, .amenities li')
      .map((_, el) => this.cleanText($(el).text()))
      .get()
      .filter((text) => text.length > 0);

    // External ID from URL
    const externalId = this.extractExternalId();

    return {
      externalId,
      source: 'era',
      sourceUrl: this.url,
      title,
      description,
      price,
      priceType: 'sale',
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
      province: this.extractProvince(city),
      country: 'Belgium',
      latitude: residence?.geo?.latitude ? Number(residence.geo.latitude) : undefined,
      longitude: residence?.geo?.longitude ? Number(residence.geo.longitude) : undefined,
      images,
      features,
      rawData: { jsonLd, html: this.html.substring(0, 5000) },
      scrapedAt: new Date(),
    };
  }

  getSource(): 'era' {
    return 'era';
  }

  extractExternalId(): string {
    // ERA.be URLs: /en/for-sale/{city}/{type}/{slug}
    // Extract the slug as external ID
    const urlParts = this.url.split('/').filter(Boolean);
    const lastPart = urlParts[urlParts.length - 1];
    return lastPart || `era-${Date.now()}`;
  }

  private hasType(entry: any, type: string): boolean {
    const t = entry?.['@type'];
    if (!t) return false;
    if (Array.isArray(t)) return t.includes(type);
    return String(t).toLowerCase() === type.toLowerCase();
  }

  private normalizePropertyType(rawType: string, title: string): string {
    const value = `${rawType} ${title}`.toLowerCase();
    if (value.includes('appartement') || value.includes('apartment')) return 'apartment';
    if (value.includes('studio')) return 'studio';
    if (value.includes('villa')) return 'villa';
    if (value.includes('grond') || value.includes('terrain') || value.includes('land')) return 'land';
    if (value.includes('woning') || value.includes('house') || value.includes('huis')) return 'house';
    return 'house';
  }

  private extractJsonLd(): Array<Record<string, any>> {
    const results: Array<Record<string, any>> = [];
    this.$('script[type="application/ld+json"]').each((_, el) => {
      const raw = this.$(el).html();
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((entry) => results.push(entry));
        } else {
          results.push(parsed);
        }
      } catch {
        // ignore malformed JSON-LD
      }
    });
    return results;
  }

  private extractImagesFromMultipleSources(...objects: any[]): any[] {
    const images: any[] = [];
    const seen = new Set<string>();

    const add = (url?: string) => {
      const normalized = this.normalizeImageUrl(url, this.url);
      if (!normalized || seen.has(normalized)) return;
      seen.add(normalized);
      images.push({ url: normalized, isMain: images.length === 0 });
    };

    // Extract from JSON-LD objects
    objects.forEach((obj) => {
      if (typeof obj?.image === 'string') add(obj.image);
      if (Array.isArray(obj?.image)) obj.image.forEach((u: string) => add(u));
      if (typeof obj?.photo === 'string') add(obj.photo);
      if (Array.isArray(obj?.photo)) obj.photo.forEach((u: string) => add(u));
    });

    // Meta images
    this.extractMetaImages().forEach((img) => add(img.url));

    // DOM selectors for ERA.be specific structure
    this.extractImagesFromHtml([
      '.property-gallery img',
      '.gallery img',
      '.photos img',
      '.object-gallery img',
      '.carousel img',
      'img[property]',
      '.media-gallery img',
    ]);

    return images;
  }
}
