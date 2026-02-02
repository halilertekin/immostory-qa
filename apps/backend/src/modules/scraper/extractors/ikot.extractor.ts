/**
 * iKot.be Extractor
 * Scrapes listing data from iKot.be Belgian real estate website
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class IKotExtractor extends BaseExtractor {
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
      address: '',
      postalCode: this.parsePostalCode(),
      country: 'Belgium',
      propertyType: 'house',
      images: this.getImageUrls(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  getSource(): 'ikot' {
    return 'ikot';
  }

  extractExternalId(): string {
    const match = this.url.match(/\/pand\/(\d+)/);
    return match ? match[1] : this.url;
  }

  private extractTitle(): string {
    return this.cleanText(this.$('h1').first().text() || this.$('title').text());
  }

  private extractDescription(): string {
    return this.cleanText(this.$('meta[name="description"]').attr('content') || '');
  }

  private extractPrice(): number | undefined {
    return this.parsePrice(this.$('.price').text());
  }

  private extractCity(): string {
    return this.cleanText(this.$('.location, .city').text());
  }

  private parsePostalCode(): string {
    const match = this.html.match(/\b(\d{4})\b/);
    return match ? match[1] : '';
  }

  private getImageUrls(): string[] {
    const images: string[] = [];
    this.$('.gallery img').each((_, el) => {
      const src = this.$(el).attr('src');
      if (src) images.push(src);
    });
    return images;
  }
}
