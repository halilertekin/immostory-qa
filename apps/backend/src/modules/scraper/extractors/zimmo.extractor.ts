/**
 * Zimmo.be Extractor
 * Extracts listing data from Zimmo property pages
 */

import { BaseExtractor } from './base.extractor';
import { Logger } from '@nestjs/common';
import type { ScrapedListing } from '../dto/scraped-listing.dto';

export class ZimmoExtractor extends BaseExtractor {
  private readonly logger = new Logger(ZimmoExtractor.name);

  getSource(): 'zimmo' {
    return 'zimmo';
  }

  extractExternalId(): string {
    // URL format: /nl/pand/te-koop/huis/city/id_12345678
    // or /nl/pand/12345678
    const match = this.url.match(/(?:id_|pand\/)(\d+)/i);
    if (match) {
      return match[1];
    }
    const codeMatch = this.url.match(/\/([A-Z]{1,3}\d{2,})\/?$/i);
    if (codeMatch) {
      return codeMatch[1];
    }
    // Try to find numeric ID in URL
    const pathMatch = this.url.split('/').filter((p) => /^\d{6,}$/.test(p));
    return pathMatch[0] || `zimmo-${Date.now()}`;
  }

  extract(): ScrapedListing {
    const $ = this.$;
    this.logger.debug(`Starting extraction for URL: ${this.url}`);

    const scriptData = this.extractPropertyScriptData();

    // Try JSON-LD first
    let jsonLdData: Record<string, unknown> = {};
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const data = JSON.parse($(el).html() || '{}');
        if (data['@type'] === 'Product' || data['@type'] === 'RealEstateListing' || data['@type'] === 'Residence') {
          jsonLdData = data;
        }
      } catch {
        // Ignore
      }
    });

    // Title
    const title =
      this.cleanText($('h1').first().text()) ||
      this.cleanText($('.property-title').text()) ||
      this.cleanText($('[data-qa="title"]').text()) ||
      'Untitled Property';

    // Description
    const description =
      this.cleanText($('.property-description').text()) ||
      this.cleanText($('[data-qa="description"]').text()) ||
      '';

    // Price
    const priceText =
      $('.property-price').text() ||
      $('[data-qa="price"]').text() ||
      $('[class*="price"]').first().text();
    const price = this.parsePrice(priceText) ?? (scriptData?.prijs ? Number(scriptData.prijs) : undefined);

    // Property Type
    const propertyType =
      this.cleanText($('.property-type').text()) ||
      this.extractPropertyTypeFromUrl();

    // Specifications
    const specs = this.extractSpecifications();
    if (scriptData?.aantal_slaapkamers) {
      specs.bedrooms = specs.bedrooms ?? Number(scriptData.aantal_slaapkamers);
    }
    if (scriptData?.aantal_badkamers) {
      specs.bathrooms = specs.bathrooms ?? Number(scriptData.aantal_badkamers);
    }
    if (scriptData?.woonopp) {
      const value = Number(scriptData.woonopp);
      if (!Number.isNaN(value)) {
        specs.livingArea = specs.livingArea ?? value;
        specs.area = specs.area ?? value;
      }
    }
    if (scriptData?.grondopp) {
      const value = Number(scriptData.grondopp);
      if (!Number.isNaN(value)) {
        specs.landArea = specs.landArea ?? value;
      }
    }
    if (scriptData?.energyLabelCategory) {
      specs.energyRating = specs.energyRating ?? String(scriptData.energyLabelCategory).toUpperCase();
    }

    specs.bedrooms = this.normalizeRoomCount(specs.bedrooms);
    specs.bathrooms = this.normalizeRoomCount(specs.bathrooms);

    // Location
    const addressFull =
      this.cleanText($('.property-address').text()) ||
      this.cleanText($('[data-qa="address"]').text()) ||
      '';

    let { city, postalCode, address } = this.parseAddress(addressFull);
    if (scriptData?.straat || scriptData?.nummer) {
      address = this.cleanText(`${scriptData.straat || ''} ${scriptData.nummer || ''}`) || address;
    }
    city = city || (scriptData?.gemeente ? String(scriptData.gemeente) : '');
    postalCode = postalCode || (scriptData?.postcode ? String(scriptData.postcode) : '');

    // Images
    let images = this.extractImagesFromHtml([
      '.swiper-slide img',
      '.gallery__image',
      '.property-gallery img',
      '.photo-gallery img',
      '[data-qa="gallery"] img',
      '.property-photos img',
      'img[src*="static.zimmo.be"]',
      'img[data-src*="static.zimmo.be"]',
    ]);
    this.logger.debug(`Found ${images.length} images via selectors`);

    const scriptImages = this.extractScriptImages(scriptData);
    if (scriptImages.length > images.length) {
      images = scriptImages;
    }

    // Fallback: Meta images (OG/Twitter)
    if (images.length === 0) {
      const metaImages = this.extractMetaImages();
      if (metaImages.length > 0) {
        images = metaImages;
      }
    }

    // Fallback: Try JSON-LD Image
    if (images.length === 0 && jsonLdData.image) {
      const img = jsonLdData.image;
      if (typeof img === 'string') {
        images.push({ url: img, isMain: true });
      } else if (Array.isArray(img)) {
        images = img.map(url => ({ url, isMain: false }));
      }
    }

    // Fallback: Regex scan for image URLs in HTML
    if (images.length === 0) {
      const htmlImages = this.extractImageUrlsFromHtml();
      if (htmlImages.length > 0) {
        images = htmlImages;
      }
    }
    this.logger.debug(`Final image count: ${images.length}`);


    // Features
    const features = this.extractFeatures();

    // Detailed sections
    const details = this.extractDetailsFromDom();
    if (scriptData) {
      const section = details.Algemeen || {};
      if (scriptData.code) section['Zimmo code'] = scriptData.code;
      if (scriptData.straat || scriptData.nummer) {
        section['Adres'] = this.cleanText(`${scriptData.straat || ''} ${scriptData.nummer || ''}`);
      }
      if (scriptData.gemeente) section['Gemeente'] = String(scriptData.gemeente);
      if (scriptData.postcode) section['Postcode'] = String(scriptData.postcode);
      if (scriptData.prijs) section['Prijs'] = String(scriptData.prijs);
      if (scriptData.epc) section['EPC'] = String(scriptData.epc);
      if (Object.keys(section).length > 0) {
        details.Algemeen = section;
      }
    }

    // Price type
    const priceType = this.determinePriceType(this.url, priceText);

    return {
      externalId: (scriptData?.code ? String(scriptData.code) : this.extractExternalId()),
      source: 'zimmo',
      sourceUrl: this.url,
      title,
      description,
      price,
      priceType,
      propertyType,
      bedrooms: specs.bedrooms,
      bathrooms: specs.bathrooms,
      area: specs.area,
      livingArea: specs.livingArea,
      landArea: specs.landArea,
      yearBuilt: specs.yearBuilt,
      energyRating: specs.energyRating,
      address,
      city,
      postalCode,
      country: 'Belgium',
      latitude: scriptData?.lat ? Number(scriptData.lat) : undefined,
      longitude: scriptData?.lon ? Number(scriptData.lon) : undefined,
      images,
      features,
      details,
      rawData: { jsonLd: jsonLdData, details },
      scrapedAt: new Date(),
    };
  }

  private extractPropertyTypeFromUrl(): string {
    const types: Record<string, string> = {
      huis: 'house',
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
    };

    const lowerUrl = this.url.toLowerCase();
    for (const [key, value] of Object.entries(types)) {
      if (lowerUrl.includes(key)) {
        return value;
      }
    }
    return 'property';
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

    // Look for specification tables/lists
    $('[class*="specification"], [class*="feature"], [class*="detail"], .property-info li').each(
      (_, el) => {
        const text = this.cleanText($(el).text()).toLowerCase();

        // Bedrooms
        if (text.includes('slaapkamer') || text.includes('bedroom') || text.includes('chambre')) {
          specs.bedrooms = this.parseInt(text);
        }
        // Bathrooms
        if (text.includes('badkamer') || text.includes('bathroom') || text.includes('salle de bain')) {
          specs.bathrooms = this.parseInt(text);
        }
        // Living Area
        if (text.includes('bewoonbare') || text.includes('living') || text.includes('habitable')) {
          specs.livingArea = this.parseArea(text);
          if (!specs.area) specs.area = specs.livingArea;
        }
        // Land Area
        if (text.includes('perceel') || text.includes('land') || text.includes('terrain')) {
          specs.landArea = this.parseArea(text);
        }
        // Total Area
        if (text.includes('oppervlakte') || text.includes('surface') || text.includes('area')) {
          if (!specs.area) specs.area = this.parseArea(text);
        }
        // Year Built
        if (text.includes('bouwjaar') || text.includes('construction') || text.includes('built')) {
          specs.yearBuilt = this.parseInt(text);
        }
        // Energy Rating
        if (text.includes('epc') || text.includes('energy')) {
          const epcMatch = text.match(/[a-g]\+?/i);
          if (epcMatch) {
            specs.energyRating = epcMatch[0].toUpperCase();
          }
        }
      }
    );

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

  private normalizeRoomCount(value?: number): number | undefined {
    if (typeof value !== 'number' || Number.isNaN(value)) return undefined;
    if (value < 0 || value > 30) return undefined;
    return value;
  }

  private parseAddress(addressFull: string): {
    city: string;
    postalCode: string;
    address: string;
  } {
    // Try to parse Belgian address format: "Street 123, 1000 City"
    const postalMatch = addressFull.match(/(\d{4})\s+([A-Za-z\s-]+)/);
    if (postalMatch) {
      return {
        postalCode: postalMatch[1],
        city: postalMatch[2].trim(),
        address: addressFull.split(',')[0]?.trim() || addressFull,
      };
    }

    return {
      city: '',
      postalCode: '',
      address: addressFull,
    };
  }

  private extractFeatures(): string[] {
    const features: string[] = [];
    const $ = this.$;

    $('[class*="feature"], [class*="amenity"], .property-features li').each((_, el) => {
      const text = this.cleanText($(el).text());
      if (text && text.length < 50 && !features.includes(text)) {
        features.push(text);
      }
    });

    return features;
  }

  private extractPropertyScriptData(): Record<string, string> | null {
    const patterns = [
      /property:\s*{([\s\S]*?)},\s*advertiser:/i,
      /property:\s*{([\s\S]*?)},\s*isPromoted:/i,
      /property:\s*{([\s\S]*?)},\s*iframeHeight:/i,
    ];

    let block: string | null = null;
    for (const pattern of patterns) {
      const match = this.html.match(pattern);
      if (match?.[1]) {
        block = match[1];
        break;
      }
    }
    if (!block) return null;

    const getString = (key: string): string | undefined => {
      const match = block.match(new RegExp(`${key}\\s*:\\s*'([^']*)'`, 'i'));
      return match?.[1];
    };

    const getNumber = (key: string): string | undefined => {
      const match = block.match(new RegExp(`${key}\\s*:\\s*([\\d.]+)`, 'i'));
      return match?.[1];
    };

    return {
      code: getString('code'),
      straat: getString('straat'),
      nummer: getString('nummer'),
      gemeente: getString('gemeente'),
      postcode: getString('postcode'),
      prijs: getNumber('prijs'),
      aantal_slaapkamers: getString('aantal_slaapkamers'),
      aantal_badkamers: getString('aantal_badkamers'),
      woonopp: getString('woonopp'),
      grondopp: getString('grondopp'),
      lat: getString('lat'),
      lon: getString('lon'),
      epc: getString('epc'),
      energyLabelCategory: getString('energyLabelCategory'),
      hoofdFoto: getString('hoofdFoto'),
    } as Record<string, string>;
  }

  private extractScriptImages(
    scriptData: Record<string, string> | null
  ): { url: string; alt?: string; isMain?: boolean }[] {
    if (!scriptData) return [];

    const images: { url: string; alt?: string; isMain?: boolean }[] = [];
    const seen = new Set<string>();

    const addUrl = (url?: string, isMain = false) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      images.push({ url, isMain });
    };

    addUrl(scriptData.hoofdFoto, true);

    const imagesMatch = this.html.match(/images:\s*(\[[\s\S]*?\])\s*,\s*fotoAmount:/i);
    if (imagesMatch?.[1]) {
      try {
        const parsed = JSON.parse(imagesMatch[1]);
        if (Array.isArray(parsed)) {
          parsed.forEach((entry: Record<string, string>, index: number) => {
            addUrl(
              entry['z-detail-large'] || entry['z-result'] || entry['z-detail'],
              index === 0
            );
          });
        }
      } catch {
        // ignore parse errors
      }
    }

    return images;
  }

  private extractImageUrlsFromHtml(): { url: string; alt?: string; isMain?: boolean }[] {
    const images: { url: string; alt?: string; isMain?: boolean }[] = [];
    const seen = new Set<string>();

    const urlRegex = new RegExp(
      'https?://[^\"\\s]+(?:zimmo|static\\.zimmo|images\\.zimmo|media\\.zimmo)[^\"\\s]+\\.(?:jpg|jpeg|png|webp)(?:\\?[^\"\\s]*)?',
      'gi'
    );
    const matches = this.html.match(urlRegex) || [];

    matches.forEach((url) => {
      if (seen.has(url)) return;
      seen.add(url);
      images.push({ url, isMain: images.length === 0 });
    });

    return images;
  }
}
