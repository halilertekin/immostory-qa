/**
 * AirBNB Extractor
 * Scrapes listing data from AirBNB (Belgian listings)
 * Note: AirBNB has dynamic content loaded via JavaScript, this extractor works with pre-rendered HTML
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class AirBNBExtractor extends BaseExtractor {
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
      bedrooms: this.extractBedrooms(),
      bathrooms: this.extractBathrooms(),
      surfaceArea: this.extractSurfaceArea(),
      features: this.extractFeatures(),
      images: this.getImageUrls(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  getSource(): 'airbnb' {
    return 'airbnb';
  }

  extractExternalId(): string {
    // AirBNB URL pattern: /rooms/[id]
    const match = this.url.match(/\/rooms\/(\d+)/);
    return match ? match[1] : this.url;
  }

  private extractTitle(): string {
    return this.cleanText(
      this.$('meta[property="og:title"]').attr('content') ||
      this.$('h1').first().text()
    );
  }

  private extractDescription(): string {
    return this.cleanText(
      this.$('meta[name="description"]').attr('content') ||
      this.$('.description').text()
    );
  }

  private extractPrice(): number | undefined {
    // Try to extract price per night
    const priceText = this.$('._1kw62dx').first().text() || // Current price selector
      this.$('.price').text();
    return this.parsePrice(priceText);
  }

  private extractCity(): string {
    const location = this.$('meta[property="og:location:locality"]').attr('content');
    return location ? this.cleanText(location) : '';
  }

  private extractAddress(): string {
    const address = this.$('meta[property="og:location:street_address"]').attr('content');
    return address ? this.cleanText(address) : '';
  }

  private parsePostalCode(): string {
    const postal = this.$('meta[property="og:location:postal_code"]').attr('content');
    return postal || '';
  }

  private extractBedrooms(): number | undefined {
    // AirBNB typically displays bedrooms as "X bedrooms"
    const bedsText = this.$('._1cz7e4q').filter((_, el) => {
      return this.$(el).text().toLowerCase().includes('bedroom');
    }).first().text();

    const match = bedsText.match(/(\d+)/);
    return match ? parseInt(match[1]) : undefined;
  }

  private extractBathrooms(): number | undefined {
    const bathsText = this.$('._1cz7e4q').filter((_, el) => {
      return this.$(el).text().toLowerCase().includes('bathroom');
    }).first().text();

    const match = bathsText.match(/(\d+)/);
    return match ? parseInt(match[1]) : undefined;
  }

  private extractSurfaceArea(): number | undefined {
    // AirBNB doesn't typically show surface area
    return undefined;
  }

  private extractFeatures(): string[] {
    const features: string[] = [];

    // Extract amenities
    this.$('._14i3z6h li').each((_, el) => {
      const feature = this.cleanText(this.$(el).text());
      if (feature) features.push(feature);
    });

    return features;
  }

  private getImageUrls(): string[] {
    const images: string[] = [];

    // Extract from gallery
    this.$('._1q3t8bi img').each((_, el) => {
      const src = this.$(el).attr('src') || this.$(el).attr('data-original-uri');
      if (src && !src.includes('profilepic')) {
        // Get high-res version
        const highRes = src.replace('/s', '/x').replace('/small', '/large');
        images.push(highRes);
      }
    });

    // Fallback to og:image
    if (images.length === 0) {
      const ogImage = this.$('meta[property="og:image"]').attr('content');
      if (ogImage) images.push(ogImage);
    }

    return images;
  }
}
