/**
 * 2dehands.be Extractor
 * Scrapes listing data from 2dehands.be Belgian marketplace (real estate section)
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class TweedehandsExtractor extends BaseExtractor {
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

  getSource(): '2dehands' {
    return '2dehands';
  }

  extractExternalId(): string {
    // 2dehands.be URL pattern: /kostenloos-te-koop/[category]/[id]-[slug]
    const match = this.url.match(/\/(\d+)(?:-|$)/);
    return match ? match[1] : this.url;
  }

  private extractJsonLd(): Partial<ScrapedListing> | null {
    const jsonLdScript = this.$('script[type="application/ld+json"]').html();
    if (!jsonLdScript) return null;

    try {
      const jsonData = JSON.parse(jsonLdScript);
      const data = Array.isArray(jsonData) ? jsonData[0] : jsonData;

      if (data['@type'] === 'SingleFamilyResidence' || data['@type'] === 'Apartment' || data['@type'] === 'Product') {
        return {
          title: this.cleanText(data.name),
          description: this.cleanText(data.description),
          price: data.offers?.price ? parseInt(data.offers.price) : undefined,
          currency: data.offers?.priceCurrency || 'EUR',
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

    const h1 = this.$('h1.title, h1.listing-title').text();
    return this.cleanText(h1);
  }

  private extractDescription(): string {
    const metaDesc = this.$('meta[name="description"]').attr('content');
    if (metaDesc) return this.cleanText(metaDesc);

    const descText = this.$('.description, .listing-description').text();
    if (descText) return this.cleanText(descText);

    return '';
  }

  private extractPrice(): number | undefined {
    const priceSelector = this.$('.price, .listing-price, .price-value');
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
    const address = this.$('.address, .location-address').text();
    if (address) return this.cleanText(address);
    return '';
  }

  private parsePostalCode(): string {
    const postalMatch = this.html.match(/\b(\d{4})\b/);
    return postalMatch ? postalMatch[1] : '';
  }

  private extractPropertyType(): string {
    const categoryText = this.$('.category, .listing-category').text();
    if (categoryText) {
      const category = this.cleanText(categoryText).toLowerCase();
      if (category.includes('appartement') || category.includes('apartment')) return 'apartment';
      if (category.includes('huis') || category.includes('house') || category.includes('villa')) return 'house';
      if (category.includes('grond') || category.includes('terrain')) return 'land';
    }

    const title = this.extractTitle().toLowerCase();
    if (title.includes('appartement') || title.includes('apartment')) return 'apartment';
    if (title.includes('huis') || title.includes('house') || title.includes('villa')) return 'house';
    if (title.includes('grond') || title.includes('terrain')) return 'land';

    return 'house';
  }

  private extractBedrooms(): number | undefined {
    const bedsText = this.$('.bedrooms, .listing-bedrooms').text();
    return this.parseInt(bedsText);
  }

  private extractBathrooms(): number | undefined {
    const bathsText = this.$('.bathrooms, .listing-bathrooms').text();
    return this.parseInt(bathsText);
  }

  private extractSurfaceArea(): number | undefined {
    const areaText = this.$('.surface, .surface-area, .listing-surface').text();
    return this.parseArea(areaText);
  }

  private extractBuildYear(): number | undefined {
    const yearText = this.$('.construction-year, .build-year, .listing-year').text();
    return this.parseInt(yearText);
  }

  private extractFeatures(): string[] {
    const features: string[] = [];
    this.$('.features li, .listing-features li, .specifications li').each((_, el) => {
      const feature = this.cleanText(this.$(el).text());
      if (feature) features.push(feature);
    });
    return features;
  }

  private getImageUrls(): string[] {
    const images: string[] = [];
    this.$('.gallery img, .listing-gallery img, .image-gallery img').each((_, el) => {
      const src = this.$(el).attr('src') || this.$(el).attr('data-src') || this.$(el).attr('data-original');
      if (src && !src.includes('placeholder') && !src.includes('no-image')) {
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
    const epcText = this.$('.epc, .energy-rating, .epc-label').text();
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
