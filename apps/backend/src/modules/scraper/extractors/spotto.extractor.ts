/**
 * Spotto.be Extractor
 * Scrapes listing data from Spotto.be Belgian real estate website
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class SpottoExtractor extends BaseExtractor {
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

  getSource(): 'spotto' {
    return 'spotto';
  }

  extractExternalId(): string {
    // Spotto.be URL pattern: /nl/te-huur/[id]/[slug] or /nl/te-koop/[id]/[slug]
    const match = this.url.match(/\/(te-huur|te-koop)\/(\d+)/);
    return match ? match[2] : this.url;
  }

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
      // JSON-LD parsing failed
    }

    return null;
  }

  private extractTitle(): string {
    const metaTitle = this.$('meta[property="og:title"]').attr('content');
    if (metaTitle) return this.cleanText(metaTitle);

    const h1 = this.$('h1').first().text();
    return this.cleanText(h1);
  }

  private extractDescription(): string {
    const metaDesc = this.$('meta[name="description"]').attr('content');
    if (metaDesc) return this.cleanText(metaDesc);

    const ogDesc = this.$('meta[property="og:description"]').attr('content');
    if (ogDesc) return this.cleanText(ogDesc);

    return '';
  }

  private extractPrice(): number | undefined {
    const priceSelector = this.$('.price, .property-price, .listing-price');
    if (priceSelector.length > 0) {
      return this.parsePrice(priceSelector.first().text());
    }
    return undefined;
  }

  private extractCity(): string {
    const breadcrumb = this.$('.breadcrumb li:last, .breadcrumbs li:last').text();
    if (breadcrumb) return this.cleanText(breadcrumb);
    return '';
  }

  private extractAddress(): string {
    const address = this.$('.address, .property-address').text();
    if (address) return this.cleanText(address);
    return '';
  }

  private parsePostalCode(): string {
    const postalMatch = this.html.match(/\b(\d{4})\b/);
    return postalMatch ? postalMatch[1] : '';
  }

  private extractPropertyType(): string {
    const typeText = this.$('.property-type').text();
    if (typeText) return this.cleanText(typeText).toLowerCase();

    const title = this.extractTitle().toLowerCase();
    if (title.includes('appartement') || title.includes('apartment')) return 'apartment';
    if (title.includes('huis') || title.includes('house') || title.includes('villa')) return 'house';
    if (title.includes('grond') || title.includes('terrain')) return 'land';

    return 'house';
  }

  private extractBedrooms(): number | undefined {
    const bedsText = this.$('.bedrooms, .property-bedrooms').text();
    return this.parseInt(bedsText);
  }

  private extractBathrooms(): number | undefined {
    const bathsText = this.$('.bathrooms, .property-bathrooms').text();
    return this.parseInt(bathsText);
  }

  private extractSurfaceArea(): number | undefined {
    const areaText = this.$('.surface, .surface-area, .property-surface').text();
    return this.parseArea(areaText);
  }

  private extractBuildYear(): number | undefined {
    const yearText = this.$('.construction-year, .build-year').text();
    return this.parseInt(yearText);
  }

  private extractFeatures(): string[] {
    const features: string[] = [];
    this.$('.features li, .property-features li').each((_, el) => {
      const feature = this.cleanText(this.$(el).text());
      if (feature) features.push(feature);
    });
    return features;
  }

  private getImageUrls(): string[] {
    const images: string[] = [];
    this.$('.gallery img, .property-gallery img, .listing-gallery img').each((_, el) => {
      const src = this.$(el).attr('src') || this.$(el).attr('data-src');
      if (src && !src.includes('placeholder')) {
        images.push(this.formatImageUrl(src));
      }
    });

    const ogImage = this.$('meta[property="og:image"]').attr('content');
    if (ogImage && images.length === 0) {
      images.push(this.formatImageUrl(ogImage));
    }

    return images;
  }

  private extractEnergyLabel(): string {
    const epcText = this.$('.epc, .energy-rating, .epc-rating').text();
    const match = epcText.match(/[A-Z][+]?/);
    return match ? match[0] : '';
  }

  private extractLatitude(): number | undefined {
    const metaLat = this.$('meta[property="place:location:latitude"]').attr('content');
    if (metaLat) return parseFloat(metaLat);
    return undefined;
  }

  private extractLongitude(): number | undefined {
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
