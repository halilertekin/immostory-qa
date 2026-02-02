/**
 * Nieuwbouwgids.be Extractor
 * Scrapes listing data from Nieuwbouwgids.be Belgian new construction website
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class NieuwbouwgidsExtractor extends BaseExtractor {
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

  getSource(): 'nieuwbouwgids' {
    return 'nieuwbouwgids';
  }

  extractExternalId(): string {
    const match = this.url.match(/\/projecten\/(\d+)/);
    return match ? match[1] : this.url;
  }

  private extractTitle(): string {
    return this.cleanText(this.$('h1').first().text());
  }

  private extractDescription(): string {
    return this.cleanText(this.$('.project-description, .description').text());
  }

  private extractPrice(): number | undefined {
    return this.parsePrice(this.$('.price, .starting-price').text());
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
    this.$('.project-gallery img').each((_, el) => {
      const src = this.$(el).attr('src');
      if (src) images.push(src);
    });
    return images;
  }
}
