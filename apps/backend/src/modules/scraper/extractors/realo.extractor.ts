/**
 * Realo.be Extractor
 * Scrapes listing data from Realo.be Belgian real estate website
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class RealoExtractor extends BaseExtractor {
  /**
   * Extract listing data
   */
  extract(): ScrapedListing {
    const externalId = this.extractExternalId();

    // Try JSON-LD first
    const jsonLdData = this.extractJsonLd();
    if (jsonLdData) {
      return {
        ...jsonLdData,
        externalId,
        source: this.getSource(),
        url: this.url,
      };
    }

    // Fallback to manual extraction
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
      propertyType: this.extractPropertyType(),
      bedrooms: this.extractBedrooms(),
      bathrooms: this.extractBathrooms(),
      surfaceArea: this.extractSurfaceArea(),
      buildYear: this.extractBuildYear(),
      features: this.extractFeatures(),
      images: this.getImageUrls(),
      energyLabel: this.extractEnergyLabel(),
      latitude: this.extractLatitude(),
      longitude: this.extractLongitude(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  getSource(): 'realo' {
    return 'realo';
  }

  extractExternalId(): string {
    // Realo.be URL pattern: /en/details/[id]/[slug]
    const match = this.url.match(/\/details\/(\d+)/);
    return match ? match[1] : this.url;
  }

  /**
   * Extract JSON-LD structured data
   */
  private extractJsonLd(): Partial<ScrapedListing> | null {
    const jsonLdScript = this.$('script[type="application/ld+json"]').html();
    if (!jsonLdScript) return null;

    try {
      const jsonData = JSON.parse(jsonLdScript);
      const data = Array.isArray(jsonData) ? jsonData[0] : jsonData;

      if (data['@type'] === 'SingleFamilyResidence' || data['@type'] === 'Apartment') {
        return {
          title: this.cleanText(data.name),
          description: this.cleanText(data.description),
          price: data.offers?.price ? parseInt(data.offers.price) : undefined,
          currency: data.offers?.priceCurrency || 'EUR',
          address: this.cleanText(data.address?.streetAddress),
          city: this.cleanText(data.address?.addressLocality),
          postalCode: this.cleanText(data.address?.postalCode),
          surfaceArea: data.floorSize ? parseInt(data.floorSize) : undefined,
          bedrooms: data.numberOfRooms,
          images: data.image ? (Array.isArray(data.image) ? data.image : [data.image]) : [],
        };
      }
    } catch (error) {
      // JSON-LD parsing failed, fall back to manual extraction
    }

    return null;
  }

  private extractTitle(): string {
    // Try meta tags first
    const metaTitle = this.$('meta[property="og:title"]').attr('content');
    if (metaTitle) return this.cleanText(metaTitle);

    // Try h1
    const h1 = this.$('h1').first().text();
    if (h1) return this.cleanText(h1);

    // Try title tag
    return this.cleanText(this.$('title').text());
  }

  private extractDescription(): string {
    // Try meta description
    const metaDesc = this.$('meta[name="description"]').attr('content');
    if (metaDesc) return this.cleanText(metaDesc);

    // Try og:description
    const ogDesc = this.$('meta[property="og:description"]').attr('content');
    if (ogDesc) return this.cleanText(ogDesc);

    return '';
  }

  private extractPrice(): number | undefined {
    // Try price in header
    const priceSelector = this.$('.price, .property-price, [data-testid="price"]');
    if (priceSelector.length > 0) {
      return this.parsePrice(priceSelector.first().text());
    }

    return undefined;
  }

  private extractCity(): string {
    // Try breadcrumbs
    const breadcrumb = this.$('.breadcrumb li:last, nav[aria-label="breadcrumb"] li:last').text();
    if (breadcrumb) return this.cleanText(breadcrumb);

    return '';
  }

  private extractAddress(): string {
    // Try address field
    const address = this.$('.address, .property-address, [data-testid="address"]').text();
    if (address) return this.cleanText(address);

    return '';
  }

  private parsePostalCode(): string {
    // Extract from address or separate field
    const postalMatch = this.html.match(/\b(\d{4})\b/);
    return postalMatch ? postalMatch[1] : '';
  }

  private extractPropertyType(): string {
    // Try type selector
    const typeText = this.$('.property-type, [data-testid="property-type"]').text();
    if (typeText) return this.cleanText(typeText).toLowerCase();

    // Try to determine from URL or title
    const title = this.extractTitle().toLowerCase();
    if (title.includes('appartement') || title.includes('apartment')) return 'apartment';
    if (title.includes('huis') || title.includes('house') || title.includes('villa')) return 'house';
    if (title.includes('grond') || title.includes('terrain')) return 'land';

    return 'house';
  }

  private extractBedrooms(): number | undefined {
    // Try bedrooms field
    const bedsText = this.$('.bedrooms, .property-bedrooms, [data-testid="bedrooms"]').text();
    return this.parseInt(bedsText);
  }

  private extractBathrooms(): number | undefined {
    // Try bathrooms field
    const bathsText = this.$('.bathrooms, .property-bathrooms, [data-testid="bathrooms"]').text();
    return this.parseInt(bathsText);
  }

  private extractSurfaceArea(): number | undefined {
    // Try surface area field
    const areaText = this.$('.surface-area, .property-surface, [data-testid="surface-area"]').text();
    return this.parseArea(areaText);
  }

  private extractBuildYear(): number | undefined {
    // Try construction year
    const yearText = this.$('.construction-year, .property-year, [data-testid="construction-year"]').text();
    return this.parseInt(yearText);
  }

  private extractFeatures(): string[] {
    const features: string[] = [];

    // Try feature list
    this.$('.features li, .property-features li, [data-testid="features"] li').each((_, el) => {
      const feature = this.cleanText(this.$(el).text());
      if (feature) features.push(feature);
    });

    return features;
  }

  private getImageUrls(): string[] {
    const images: string[] = [];

    // Try image gallery
    this.$('.gallery img, .property-gallery img, [data-testid="gallery"] img').each((_, el) => {
      const src = this.$(el).attr('src') || this.$(el).attr('data-src');
      if (src && !src.includes('placeholder')) {
        images.push(this.formatImageUrl(src));
      }
    });

    // Try og:image
    const ogImage = this.$('meta[property="og:image"]').attr('content');
    if (ogImage && images.length === 0) {
      images.push(this.formatImageUrl(ogImage));
    }

    return images;
  }

  private extractEnergyLabel(): string {
    // Try EPC rating
    const epcText = this.$('.epc, .energy-rating, [data-testid="epc-rating"]').text();
    const match = epcText.match(/[A-Z][+]?/);
    return match ? match[0] : '';
  }

  private extractLatitude(): number | undefined {
    // Try geo coordinates
    const metaLat = this.$('meta[property="place:location:latitude"]').attr('content');
    if (metaLat) return parseFloat(metaLat);

    return undefined;
  }

  private extractLongitude(): number | undefined {
    // Try geo coordinates
    const metaLng = this.$('meta[property="place:location:longitude"]').attr('content');
    if (metaLng) return parseFloat(metaLng);

    return undefined;
  }

  private formatImageUrl(url: string): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('//')) return 'https:' + url;
    return url;
  }
}
