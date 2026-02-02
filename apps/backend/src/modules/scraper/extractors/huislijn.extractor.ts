/**
 * Huislijn.be Extractor
 * Scrapes listing data from Huislijn.be Belgian real estate website
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class HuislijnExtractor extends BaseExtractor {
  extract(): ScrapedListing {
    const externalId = this.extractExternalId();
    return {
      externalId,
      source: this.getSource(),
      url: this.url,
      title: this.extractTitle(),
      description: this.extractDescription(),
      price: this.extractPrice(),
      currency: 'EUR',
      city: this.extractCity(),
      address: this.extractAddress(),
      postalCode: this.parsePostalCode(),
      country: 'Belgium',
      propertyType: 'house',
      images: this.getImageUrls(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  getSource(): 'huislijn' {
    return 'huislijn';
  }

  extractExternalId(): string {
    const match = this.url.match(/\/te-koop\/(\d+)/);
    return match ? match[1] : this.url;
  }

  private extractTitle(): string {
    return this.cleanText(this.$('h1').first().text() || this.$('meta[property="og:title"]').attr('content'));
  }

  private extractDescription(): string {
    return this.cleanText(this.$('meta[name="description"]').attr('content') || '');
  }

  private extractPrice(): number | undefined {
    return this.parsePrice(this.$('.object-price, .price').text());
  }

  private extractCity(): string {
    return this.cleanText(this.$('.object-location, .city').text());
  }

  private extractAddress(): string {
    return this.cleanText(this.$('.object-address, .address').text());
  }

  private parsePostalCode(): string {
    const match = this.html.match(/\b(\d{4})\b/);
    return match ? match[1] : '';
  }

  private getImageUrls(): string[] {
    const images: string[] = [];
    this.$('.fotos img, .gallery img').each((_, el) => {
      const src = this.$(el).attr('data-src') || this.$(el).attr('src');
      if (src && !src.includes('placeholder')) images.push(src);
    });
    return images;
  }
}
