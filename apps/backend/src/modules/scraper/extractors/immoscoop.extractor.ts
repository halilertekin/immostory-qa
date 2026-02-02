/**
 * Immoscoop.be Extractor
 * Extracts listing data from Immoscoop property pages
 */

import { Logger } from '@nestjs/common';
import { BaseExtractor } from './base.extractor';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class ImmoscoopExtractor extends BaseExtractor {
  private readonly logger = new Logger(ImmoscoopExtractor.name);

  getSource(): 'immoscoop' {
    return 'immoscoop';
  }

  extractExternalId(): string {
    // URL format: /nl/te-koop/huis/city/12345678
    // or /detail/12345678
    const match = this.url.match(/(?:detail\/|\/|-)(\d{6,})/);
    if (match) {
      return match[1];
    }
    // Try to find numeric ID in URL path
    const pathMatch = this.url.split('/').filter((p) => /^\d{6,}$/.test(p));
    return pathMatch[0] || `immoscoop-${Date.now()}`;
  }

  extract(): ScrapedListing {
    const $ = this.$;
    const nextData = this.extractNextData();
    const prop = nextData?.property;

    this.logger.verbose(`[${new Date().toISOString()}] Parsing Immoscoop page...`);


    // Try JSON-LD first
    let jsonLdData: Record<string, unknown> = {};
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const data = JSON.parse($(el).html() || '{}');
        if (data['@type'] === 'Product' || data['@type'] === 'RealEstateListing') {
          jsonLdData = data;
        }
      } catch {
        // Ignore
      }
    });

    // Title
    const title =
      this.cleanText($('h1').first().text()) ||
      this.cleanText($('h1.heading-2').text()) ||
      this.cleanText($('.property-title').text()) ||
      this.cleanText(prop?.h1Title) ||
      this.cleanText(prop?.title) ||
      'Untitled Property';

    // Description (Omschrijving) - Target specific classes found in browser tests
    const description =
      this.cleanText($('div[class*="description_description"]').text()) ||
      this.cleanText($('.property-description').text()) ||
      this.cleanText($('.detail-description').text()) ||
      this.cleanText($('[class*="description"]').first().text()) ||
      this.cleanText(prop?.description) ||
      '';

    // Price
    const priceText =
      $('.property-price').text() ||
      $('.detail-price').text() ||
      $('[class*="price"]').first().text() ||
      this.cleanText(prop?.price?.label);
    const price = this.parsePrice(priceText) ?? (prop?.price?.slug ? Number(prop.price.slug) : undefined);

    // Property Type
    const rawPropertyType =
      this.cleanText($('.property-type').text()) ||
      this.cleanText(prop?.propertyType?.slug) ||
      this.cleanText(prop?.propertyType?.label) ||
      this.extractPropertyTypeFromUrl();
    const propertyType = this.normalizePropertyType(rawPropertyType);

    // Specifications
    const specs = this.extractSpecifications();

    // Location
    let city = this.extractCity();
    let postalCode = this.extractPostalCodeFromHtml();
    let address = this.cleanText($('.property-address, .detail-address').text());
    if (prop?.address) {
      const street = prop.address.street;
      const number = prop.address.houseNumber?.number;
      const extension = prop.address.houseNumber?.extension;
      const fullAddress = this.cleanText(
        `${street || ''} ${number || ''}${extension ? ` ${extension}` : ''}`
      );
      address = fullAddress || address;
      city = city || prop.address.city?.label || prop.address.municipality?.label || '';
      postalCode = postalCode || (prop.address.postalCode ? String(prop.address.postalCode) : '');
    }

    // Images
    let images = this.extractImagesFromHtml([
      '.property-gallery img',
      '.detail-gallery img',
      '.photo-gallery img',
      '[class*="gallery"] img',
      '.swiper-slide img',
      '.carousel img',
      'img[src*="images.immoscoop.be"]',
    ]);

    // Check JSON-LD for images
    if (images.length === 0 && (jsonLdData as any)?.image) {
      const ldImages = (jsonLdData as any).image;
      if (Array.isArray(ldImages)) {
        images = ldImages.map((url: string, index: number) => ({
          url,
          isMain: index === 0,
        }));
      } else if (typeof ldImages === 'string') {
        images = [{ url: ldImages, isMain: true }];
      }
    }

    if (Array.isArray(prop?.images) && prop.images.length > images.length) {
      images = prop.images.map((img: any, index: number) => ({
        url: img.sizes?.['1280'] || img.sizes?.['1024'] || img.url,
        isMain: index === 0,
      }));
    }

    // De-duplicate and ensure absolute URLs
    const seenUrls = new Set<string>();
    images = images.filter(img => {
      if (!img.url || seenUrls.has(img.url)) return false;
      seenUrls.add(img.url);
      return true;
    });

    // Features
    const features = this.extractFeatures();
    if (Array.isArray(prop?.features)) {
      const nextFeatures = prop.features
        .map((f: any) => (f?.value ? `${f.title}: ${f.value}` : f?.title))
        .filter(Boolean);
      if (nextFeatures.length > features.length) {
        features.splice(0, features.length, ...nextFeatures);
      }
    }

    // Detailed sections
    const details = this.extractDetailsFromDom();
    const nextDetails = this.extractDetailsFromNext(prop);
    for (const [section, values] of Object.entries(nextDetails.details)) {
      details[section] = { ...(details[section] || {}), ...values };
    }

    // Price type
    const priceType = this.determinePriceType(this.url, priceText);

    this.logger.log(`[${new Date().toISOString()}] Extracted Immoscoop listing: ${title}, Price: ${price}, City: ${city}`);
    return {
      externalId: this.extractExternalId(),
      source: 'immoscoop',
      sourceUrl: this.url,
      title,
      description,
      price,
      priceType,
      propertyType,
      bedrooms: nextDetails.derived.bedrooms ?? specs.bedrooms,
      bathrooms: nextDetails.derived.bathrooms ?? specs.bathrooms,
      area: nextDetails.derived.area ?? specs.area,
      livingArea: nextDetails.derived.livingArea ?? specs.livingArea,
      landArea: nextDetails.derived.landArea ?? specs.landArea,
      yearBuilt: nextDetails.derived.yearBuilt ?? specs.yearBuilt,
      energyRating: nextDetails.derived.energyRating ?? specs.energyRating,
      address,
      city,
      postalCode,
      country: 'Belgium',
      latitude: prop?.address?.geo?.lat,
      longitude: prop?.address?.geo?.long,
      images,
      features,
      details,
      rawData: { jsonLd: jsonLdData, details, nextData: prop },
      scrapedAt: new Date(),
    };
  }

  private extractPropertyTypeFromUrl(): string {
    const types: Record<string, string> = {
      huis: 'house',
      woning: 'house',
      house: 'house',
      maison: 'house',
      appartement: 'apartment',
      apartment: 'apartment',
      villa: 'villa',
      studio: 'studio',
      loft: 'loft',
      duplex: 'duplex',
      penthouse: 'penthouse',
      grond: 'land',
      terrain: 'land',
      handelspand: 'commercial',
      kantoor: 'office',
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
      huis: 'house',
      woonhuis: 'house',
      woning: 'house',
      house: 'house',
      maison: 'house',
      appartement: 'apartment',
      apartment: 'apartment',
      villa: 'villa',
      studio: 'studio',
      loft: 'loft',
      duplex: 'duplex',
      penthouse: 'penthouse',
      grond: 'land',
      terrain: 'land',
      handelspand: 'commercial',
      kantoor: 'office',
    };

    const normalized = type.toLowerCase().trim();
    return types[normalized] || 'other';
  }

  private extractCity(): string {
    const $ = this.$;

    // Try various selectors
    const cityText =
      this.cleanText($('.property-city').text()) ||
      this.cleanText($('.detail-city').text()) ||
      this.cleanText($('[class*="location"]').first().text()) ||
      '';

    if (cityText) {
      // Extract city from "1000 Brussels" format
      const match = cityText.match(/\d{4}\s+([A-Za-z\s-]+)/);
      if (match) return match[1].trim();
      return cityText;
    }

    // Extract from URL
    return this.extractCityFromUrl();
  }

  private extractCityFromUrl(): string {
    // URL: /nl/te-koop/huis/city-name/12345678
    const parts = this.url.split('/');
    const idIndex = parts.findIndex((p) => /^\d{6,}$/.test(p));
    if (idIndex > 0) {
      const cityPart = parts[idIndex - 1];
      return cityPart.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    }
    return '';
  }

  private extractPostalCodeFromHtml(): string {
    const $ = this.$;
    const text =
      $('.property-address').text() ||
      $('.detail-address').text() ||
      $('[class*="location"]').text();

    const match = text.match(/\b(\d{4})\b/);
    return match ? match[1] : '';
  }

  private extractSpecifications(): {
    bedrooms?: number;
    bathrooms?: number;
    area?: number;
    livingArea?: number;
    landArea?: number;
    yearBuilt?: number;
    energyRating?: string;
  } {
    const $ = this.$;
    const specs: Record<string, unknown> = {};

    // Look for specification elements
    $(
      '[class*="specification"], [class*="feature"], [class*="detail"], .property-info li, .kenmerken li, [class*="feature-values_component"]'
    ).each((_, el) => {
      const text = this.cleanText($(el).text()).toLowerCase();
      const parent = $(el).parent();
      const nextSibling = $(el).next();

      // Better pair extraction: label in one div, value in next
      const label = this.cleanText($(el).find('[class*="label"]').text() || $(el).text());
      const value = this.cleanText($(el).find('[class*="value"]').text() || nextSibling.text());

      // Bedrooms
      if (text.includes('slaapkamer') || text.includes('bedroom') || text.includes('chambre')) {
        specs.bedrooms = specs.bedrooms || this.parseInt(value) || this.parseInt(text);
      }
      // Bathrooms
      if (text.includes('badkamer') || text.includes('bathroom') || text.includes('salle de bain')) {
        specs.bathrooms = specs.bathrooms || this.parseInt(value) || this.parseInt(text);
      }
      // Living Area
      if (
        text.includes('bewoonbare') ||
        text.includes('woonoppervlakte') ||
        text.includes('living') ||
        text.includes('woonopp')
      ) {
        const val = this.parseArea(value) || this.parseArea(text);
        if (val) {
          specs.livingArea = specs.livingArea || val;
          if (!specs.area) specs.area = val;
        }
      }
      // Land Area
      if (text.includes('perceel') || text.includes('grond') || text.includes('terrain')) {
        specs.landArea = specs.landArea || this.parseArea(value) || this.parseArea(text);
      }
      // Total Area
      if (text.includes('oppervlakte') || text.includes('surface')) {
        const val = this.parseArea(value) || this.parseArea(text);
        if (val && !specs.area) specs.area = val;
      }
      // Year Built
      if (text.includes('bouwjaar') || text.includes('construction')) {
        specs.yearBuilt = specs.yearBuilt || this.parseInt(value) || this.parseInt(text);
      }
      // Energy Rating
      if (text.includes('epc') || text.includes('energieklasse') || text.includes('e-peil')) {
        const epcMatch = (value + ' ' + text).match(/[a-g]\+?/i);
        if (epcMatch && !specs.energyRating) {
          specs.energyRating = epcMatch[0].toUpperCase();
        }
      }
    });

    return specs as {
      bedrooms?: number;
      bathrooms?: number;
      area?: number;
      livingArea?: number;
      landArea?: number;
      yearBuilt?: number;
      energyRating?: string;
    };
  }

  private extractFeatures(): string[] {
    const features: string[] = [];
    const $ = this.$;

    $('[class*="feature"], [class*="amenity"], [class*="kenmerk"], .property-features li').each(
      (_, el) => {
        const text = this.cleanText($(el).text());
        if (text && text.length < 50 && !features.includes(text)) {
          features.push(text);
        }
      }
    );

    return features;
  }

  private extractNextData(): { property?: any } | null {
    const raw = this.$('#__NEXT_DATA__').html();
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      return data?.props?.pageProps || null;
    } catch {
      return null;
    }
  }

  private extractDetailsFromNext(prop: any): {
    details: Record<string, Record<string, string>>;
    derived: {
      bedrooms?: number;
      bathrooms?: number;
      livingArea?: number;
      landArea?: number;
      area?: number;
      yearBuilt?: number;
      energyRating?: string;
    };
  } {
    const details: Record<string, Record<string, string>> = {};
    const derived: {
      bedrooms?: number;
      bathrooms?: number;
      livingArea?: number;
      landArea?: number;
      area?: number;
      yearBuilt?: number;
      energyRating?: string;
    } = {};

    const addDetail = (section: string, title?: string, value?: string) => {
      if (!title || !value) return;
      if (!details[section]) details[section] = {};
      if (details[section][title]) return;
      details[section][title] = value;
    };

    const parseNumber = (value: string | number | undefined): number | undefined => {
      if (value == null) return undefined;
      const cleaned = String(value).replace(',', '.').match(/[\d.]+/);
      if (!cleaned) return undefined;
      const num = parseFloat(cleaned[0]);
      return Number.isNaN(num) ? undefined : num;
    };

    if (Array.isArray(prop?.propertyDetailGroups)) {
      prop.propertyDetailGroups.forEach((group: any) => {
        const section = group?.group || 'Details';
        const entries = group?.propertyDetails || [];
        entries.forEach((entry: any) => {
          const title = this.cleanText(entry?.title);
          const value = this.cleanText(entry?.description);
          addDetail(section, title, value);

          const lower = title.toLowerCase();
          if (!derived.bedrooms && lower.includes('slaapkamer')) {
            derived.bedrooms = parseNumber(value);
          }
          if (!derived.bathrooms && lower.includes('badkamer')) {
            derived.bathrooms = parseNumber(value);
          }
          if (!derived.livingArea && lower.includes('bewoonbare')) {
            derived.livingArea = parseNumber(value);
            derived.area = derived.area ?? derived.livingArea;
          }
          if (!derived.landArea && (lower.includes('perceel') || lower.includes('grond'))) {
            derived.landArea = parseNumber(value);
          }
          if (!derived.yearBuilt && lower.includes('bouwjaar')) {
            derived.yearBuilt = parseNumber(value);
          }
          if (!derived.energyRating && lower.includes('epc')) {
            derived.energyRating = value.toUpperCase();
          }
        });
      });
    }

    if (Array.isArray(prop?.features)) {
      prop.features.forEach((feature: any) => {
        const title = this.cleanText(feature?.title);
        const value = feature?.value != null ? this.cleanText(String(feature.value)) : '';
        if (title && value) {
          addDetail('Overzicht', title, value);
        }

        const id = String(feature?.id || '').toLowerCase();
        if (!derived.energyRating && (id.includes('epc') || title.toLowerCase().includes('epc'))) {
          derived.energyRating = value.toUpperCase();
        }
        if (!derived.bedrooms && id.includes('bedroom')) {
          derived.bedrooms = parseNumber(value);
        }
        if (!derived.bathrooms && id.includes('bathroom')) {
          derived.bathrooms = parseNumber(value);
        }
        if (!derived.livingArea && id.includes('livable')) {
          derived.livingArea = parseNumber(value);
          derived.area = derived.area ?? derived.livingArea;
        }
      });
    }

    return { details, derived };
  }
}
