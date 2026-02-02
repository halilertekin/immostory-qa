/**
 * Immoweb.be Extractor
 * Extracts listing data from Immoweb property pages
 */

import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class ImmowebExtractor extends BaseExtractor {
  getSource(): 'immoweb' {
    return 'immoweb';
  }

  extractExternalId(): string {
    // URL format: /en/classified/for-sale/house/city/12345678
    // or /nl/te-koop/huis/city/12345678
    const match = this.url.match(/\/(\d{7,10})(?:\?|$|\/)/);
    if (match) {
      return match[1];
    }
    // Fallback: try to find in URL path
    const pathMatch = this.url.split('/').filter((p) => /^\d{7,10}$/.test(p));
    return pathMatch[0] || `immoweb-${Date.now()}`;
  }

  extract(): ScrapedListing {
    const $ = this.$;

    // Try to find JSON-LD data first (most reliable)
    let jsonLdData: Record<string, unknown> = {};
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const data = JSON.parse($(el).html() || '{}');
        if (data['@type'] === 'Product' || data['@type'] === 'RealEstateListing') {
          jsonLdData = data;
        }
      } catch {
        // Ignore parse errors
      }
    });

    // Extract window.classified data (Immoweb specific)
    let classifiedData: Record<string, unknown> = {};
    $('script').each((_, el) => {
      const content = $(el).html() || '';
      const match = content.match(/window\.classified\s*=\s*({[\s\S]*?});/);
      if (match) {
        try {
          classifiedData = JSON.parse(match[1]);
        } catch {
          // Ignore parse errors
        }
      }
    });

    // Title
    const title =
      this.cleanText($('h1.classified__title').text()) ||
      this.cleanText($('[data-testid="classified-title"]').text()) ||
      this.cleanText($('title').text().split('|')[0]) ||
      'Untitled Property';

    // Description (Omschrijving)
    const description =
      this.cleanText($('.classified__description').text()) ||
      this.cleanText($('[data-testid="classified-description"]').text()) ||
      this.cleanText($('#classified-description-content').text()) ||
      this.cleanText($('meta[property="og:description"]').attr('content')) ||
      this.cleanText($('meta[name="description"]').attr('content')) ||
      '';

    // Price
    const priceText =
      $('[data-testid="classified-price"]').text() ||
      $('.classified__price').text() ||
      $('[class*="price"]').first().text();
    const priceFromClassified = this.extractNumberFromPaths(classifiedData as Record<string, unknown>, [
      'price',
      'price.mainValue',
      'price.value',
      'price.price',
      'transaction.sale.price',
      'transaction.sale.priceInEuro',
      'transaction.sale.publicSalePrice',
      'transaction.sale.estimatedPrice',
      'transaction.sale.amount',
      'transaction.sale.priceDisplay',
    ]);
    const priceFromJsonLd = this.extractNumberFromPaths(jsonLdData as Record<string, unknown>, [
      'offers.price',
      'offers.priceSpecification.price',
      'offers.lowPrice',
      'offers.highPrice',
      'price',
    ]);

    let price = priceFromClassified ?? priceFromJsonLd ?? this.parsePrice(priceText);
    if (typeof price === 'number' && price > 100_000_000) {
      const fallbackMatch = priceText?.match(/(\d{2,3}(?:[.,\s]\d{3})+)/);
      const fallback = fallbackMatch ? this.parsePrice(fallbackMatch[1]) : undefined;
      if (fallback) {
        price = fallback;
      }
    }

    // Property Type
    const classifiedProperty = (classifiedData as Record<string, Record<string, unknown>>).property || {};
    const rawPropertyType =
      classifiedProperty.type ||
      this.cleanText($('[data-testid="classified-type"]').text()) ||
      this.extractPropertyTypeFromUrl();
    const propertyType = this.normalizePropertyType(String(rawPropertyType || ''));

    // Bedrooms & Bathrooms
    const bedrooms =
      this.extractNumber(classifiedData, 'property.bedroomCount') ||
      this.parseInt($('[data-testid="bedrooms"]').text()) ||
      this.parseInt($('.classified__information--bedrooms').text());

    const bathrooms =
      this.extractNumber(classifiedData, 'property.bathroomCount') ||
      this.parseInt($('[data-testid="bathrooms"]').text()) ||
      this.parseInt($('.classified__information--bathrooms').text());

    // Area
    const areaText =
      $('[data-testid="living-area"]').text() ||
      $('.classified__information--area').text();
    const area =
      this.extractNumber(classifiedData, 'property.netHabitableSurface') ||
      this.parseArea(areaText);

    const landAreaText = $('[data-testid="land-area"]').text();
    const landArea =
      this.extractNumber(classifiedData, 'property.landSurface') ||
      this.parseArea(landAreaText);

    // Location
    const location = (classifiedProperty.location as { locality?: string; postalCode?: string; street?: string; province?: string }) || {};
    const city =
      location.locality ||
      this.cleanText($('[data-testid="classified-address-locality"]').text()) ||
      this.extractCityFromUrl();

    const postalCode =
      location.postalCode ||
      this.cleanText($('[data-testid="classified-address-postal-code"]').text());

    const address =
      location.street ||
      this.cleanText($('[data-testid="classified-address"]').text());

    const province = location.province || '';

    // Coordinates
    const latitude = this.extractNumber(classifiedData, 'property.location.latitude');
    const longitude = this.extractNumber(classifiedData, 'property.location.longitude');

    // Energy Rating
    const energyRatingValue = this.extractFromClassified(classifiedData, 'transaction.certificates.primaryEnergyConsumptionPerSqm');
    const energyRating =
      (typeof energyRatingValue === 'string' || typeof energyRatingValue === 'number' ? String(energyRatingValue) : null) ||
      this.cleanText($('[data-testid="epc-score"]').text()) ||
      this.cleanText($('.classified__epc').text());

    // Year Built
    const yearBuilt =
      this.extractNumber(classifiedData, 'property.building.constructionYear') ||
      this.parseInt($('[data-testid="construction-year"]').text());

    // Images
    const images = this.extractImmowebImages(classifiedData);

    // Features
    const features = this.extractFeatures(classifiedData);

    // Detailed sections
    const details = this.extractDetailsFromDom();
    if (!details.Algemeen) details.Algemeen = {};
    if (!details.Algemeen['Immoweb code']) {
      details.Algemeen['Immoweb code'] = this.extractExternalId();
    }

    // Price type
    const priceType = this.determinePriceType(this.url, priceText);

    return {
      externalId: this.extractExternalId(),
      source: 'immoweb',
      sourceUrl: this.url,
      title,
      description,
      price,
      priceType,
      propertyType: String(propertyType || ''),
      bedrooms,
      bathrooms,
      area,
      livingArea: area,
      landArea,
      yearBuilt,
      energyRating: String(energyRating || ''),
      address,
      city,
      postalCode,
      province,
      country: 'Belgium',
      latitude,
      longitude,
      images,
      features,
      details,
      rawData: { jsonLd: jsonLdData, classified: classifiedData, details },
      scrapedAt: new Date(),
    };
  }

  private extractFromClassified(data: Record<string, unknown>, path: string): unknown {
    const parts = path.split('.');
    let current: unknown = data;
    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }
    return current;
  }

  private extractNumber(data: Record<string, unknown>, path: string): number | undefined {
    const value = this.extractFromClassified(data, path);
    if (typeof value === 'number') return value;
    if (typeof value === 'string') {
      const parsed = parseFloat(value);
      return isNaN(parsed) ? undefined : parsed;
    }
    return undefined;
  }

  private extractNumberFromPaths(data: Record<string, unknown>, paths: string[]): number | undefined {
    for (const path of paths) {
      const raw = this.extractFromClassified(data, path);
      if (typeof raw === 'number' && !Number.isNaN(raw)) return raw;
      if (typeof raw === 'string') {
        const parsed = this.parsePrice(raw);
        if (typeof parsed === 'number') return parsed;
      }
    }
    return undefined;
  }

  private extractPropertyTypeFromUrl(): string {
    const types: Record<string, string> = {
      house: 'house',
      huis: 'house',
      maison: 'house',
      apartment: 'apartment',
      appartement: 'apartment',
      villa: 'villa',
      studio: 'studio',
      loft: 'loft',
      duplex: 'duplex',
      penthouse: 'penthouse',
    };

    const lowerUrl = this.url.toLowerCase();
    for (const [key, value] of Object.entries(types)) {
      if (lowerUrl.includes(key)) {
        return value;
      }
    }
    return 'property';
  }

  private normalizePropertyType(type: string): string {
    const types: Record<string, string> = {
      house: 'house',
      huis: 'house',
      maison: 'house',
      apartment: 'apartment',
      appartement: 'apartment',
      villa: 'villa',
      studio: 'studio',
      loft: 'loft',
      duplex: 'duplex',
      penthouse: 'penthouse',
      land: 'land',
      grond: 'land',
      garage: 'garage',
      office: 'office',
      kantoor: 'office',
      commercial: 'commercial',
      handelspand: 'commercial',
    };

    const normalized = type.toLowerCase().trim();
    return types[normalized] || 'other';
  }

  private extractCityFromUrl(): string {
    // URL: /en/classified/for-sale/house/city-name/12345678
    const match = this.url.match(/\/([^/]+)\/\d{7,10}/);
    if (match) {
      return match[1].replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    }
    return '';
  }

  private extractImmowebImages(classifiedData: Record<string, unknown>): { url: string; alt?: string; isMain?: boolean }[] {
    const images: { url: string; alt?: string; isMain?: boolean }[] = [];
    const seenUrls = new Set<string>();

    // Try to get from classified data first
    const media = this.extractFromClassified(classifiedData, 'media.pictures') as Array<{ largeUrl?: string; mediumUrl?: string; smallUrl?: string }> | undefined;
    if (Array.isArray(media)) {
      for (let i = 0; i < media.length; i++) {
        const pic = media[i];
        const url = pic.largeUrl || pic.mediumUrl || pic.smallUrl;
        if (url && !seenUrls.has(url)) {
          seenUrls.add(url);
          images.push({
            url,
            isMain: i === 0,
          });
        }
      }
    }

    // Fallback to HTML extraction
    if (images.length === 0) {
      const htmlImages = this.extractImagesFromHtml([
        '.classified-gallery img',
        '[data-testid="gallery-image"]',
        '.classified__photos img',
        '.gallery-pictures img',
        '#gallery-content img',
        'img[src*="images.immoweb.be"]',
        'img[data-src*="images.immoweb.be"]',
      ]);

      // If still no images, fallback to meta tags (og:image)
      if (htmlImages.length === 0) {
        return this.extractMetaImages();
      }

      return htmlImages.length > 0 ? htmlImages : this.extractMetaImages();
    }

    return images;
  }

  private extractFeatures(classifiedData: Record<string, unknown>): string[] {
    const features: string[] = [];

    // Extract from classified data
    const property = classifiedData.property as Record<string, unknown> | undefined;
    if (property) {
      if (property.hasGarden) features.push('Garden');
      if (property.hasTerrace) features.push('Terrace');
      if (property.hasBalcony) features.push('Balcony');
      if (property.hasGarage) features.push('Garage');
      if (property.hasParking) features.push('Parking');
      if (property.hasSwimmingPool) features.push('Swimming Pool');
      if (property.hasLift) features.push('Elevator');
      if (property.hasCellar) features.push('Cellar');
      if (property.hasAttic) features.push('Attic');
    }

    // Extract from HTML
    this.$('.classified__information-item, [data-testid^="feature-"]').each((_, el) => {
      const text = this.cleanText(this.$(el).text());
      if (text && text.length < 50 && !features.includes(text)) {
        features.push(text);
      }
    });

    return features;
  }
}
