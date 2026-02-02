/**
 * Swevers.be Extractor
 * Extracts listing data from Swevers property pages
 */

import { BaseExtractor } from './base.extractor';
import { Logger } from '@nestjs/common';
import type { ScrapedListing, ScrapedImage } from '../dto/scraped-listing.dto';

export class SweversExtractor extends BaseExtractor {
  private readonly logger = new Logger(SweversExtractor.name);

  getSource(): 'swevers' {
    return 'swevers';
  }

  extractExternalId(): string {
    const match = this.url.match(/\/(\d{6,})/);
    return match?.[1] || `swevers-${Date.now()}`;
  }

  extract(): ScrapedListing {
    const $ = this.$;
    this.logger.debug(`Starting extraction for URL: ${this.url}`);

    const jsonLd = this.extractJsonLd();
    const residence = jsonLd.find((entry) => this.hasType(entry, 'Residence')) || {};
    const listing = jsonLd.find((entry) => this.hasType(entry, 'RealEstateListing')) || {};

    const title =
      this.cleanText($('h1').first().text()) ||
      this.cleanText($('meta[property="og:title"]').attr('content')) ||
      this.cleanText(residence.name as string) ||
      'Untitled Property';

    const description =
      this.cleanText($('meta[name="description"]').attr('content')) ||
      this.cleanText(residence.description as string) ||
      '';

    const priceText =
      this.cleanText($('.pub-price__value').first().text()) ||
      this.cleanText($('.detail--price').first().text()) ||
      this.cleanText($('tr:contains("Prijs") td.kenmerk').first().text());

    const price =
      this.parsePrice(priceText) ||
      this.parsePrice(String(listing?.offers?.[0]?.price || listing?.offers?.price || '')) ||
      undefined;

    const rawType = this.cleanText(residence['@type'] as string);
    const propertyType = this.normalizePropertyType(rawType, title);

    const additional = Array.isArray(residence.additionalProperty)
      ? residence.additionalProperty
      : [];

    const toNumber = (value?: string) => {
      if (!value) return undefined;
      const normalized = value.replace(/[^\d.,]/g, '').replace('.', '').replace(',', '.');
      const num = Number(normalized);
      return Number.isNaN(num) ? undefined : num;
    };

    const getAdditional = (label: string) =>
      additional.find((item: any) =>
        String(item?.name || '').toLowerCase().includes(label.toLowerCase())
      )?.value;

    const livingArea = toNumber(getAdditional('Bewoonbare'));
    const landArea = toNumber(getAdditional('Perceel'));
    const bedrooms = toNumber(getAdditional('Slaapkamers'));
    const bathrooms = toNumber(getAdditional('Badkamers'));

    const addressData = residence?.geo?.address || {};
    const address = this.cleanText(addressData.streetAddress || '');
    const postalCode = this.cleanText(addressData.postalCode || '');
    const city = this.cleanText(addressData.addressRegion || addressData.addressLocality || '');

    const images: ScrapedImage[] = this.collectImages(residence);

    const details = this.extractDetailsFromDom();
    this.extractDetailsFromDomCustom(details);
    if (address) {
      details.Algemeen = details.Algemeen || {};
      details.Algemeen['Adres'] = address;
    }
    if (postalCode) {
      details.Algemeen = details.Algemeen || {};
      details.Algemeen['Postcode'] = postalCode;
    }
    if (city) {
      details.Algemeen = details.Algemeen || {};
      details.Algemeen['Gemeente'] = city;
    }
    const detailPrice = details.Algemeen?.Prijs
      ? this.parsePrice(details.Algemeen.Prijs)
      : undefined;
    const finalPrice =
      detailPrice && (!price || detailPrice > price) ? detailPrice : price;

    return {
      externalId: this.extractExternalId(),
      source: 'swevers',
      sourceUrl: this.url,
      title,
      description,
      price: finalPrice,
      priceType: 'sale',
      propertyType,
      bedrooms,
      bathrooms,
      area: livingArea,
      livingArea,
      landArea,
      address,
      city,
      postalCode,
      country: 'Belgium',
      latitude: residence?.geo?.latitude ? Number(residence.geo.latitude) : undefined,
      longitude: residence?.geo?.longitude ? Number(residence.geo.longitude) : undefined,
      images,
      features: additional.map((item: any) => String(item?.name || item?.value || '')).filter(Boolean),
      details,
      rawData: { jsonLd },
      scrapedAt: new Date(),
    };
  }

  private hasType(entry: any, type: string): boolean {
    const t = entry?.['@type'];
    if (!t) return false;
    if (Array.isArray(t)) return t.includes(type);
    return String(t).toLowerCase() === type.toLowerCase();
  }

  private normalizePropertyType(rawType: string, title: string): string {
    const value = `${rawType} ${title}`.toLowerCase();
    if (value.includes('appartement') || value.includes('apartment')) return 'apartment';
    if (value.includes('studio')) return 'studio';
    if (value.includes('villa')) return 'villa';
    if (value.includes('grond') || value.includes('terrain')) return 'land';
    return 'house';
  }

  private extractJsonLd(): Array<Record<string, any>> {
    const results: Array<Record<string, any>> = [];
    this.$('script[type="application/ld+json"]').each((_, el) => {
      const raw = this.$(el).html();
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((entry) => results.push(entry));
        } else {
          results.push(parsed);
        }
      } catch {
        // ignore malformed JSON-LD
      }
    });
    return results;
  }

  private collectImages(residence: any): ScrapedImage[] {
    const images: ScrapedImage[] = [];
    const seen = new Set<string>();

    const add = (url?: string) => {
      const normalized = this.normalizeImageUrl(url, this.url);
      if (!normalized || seen.has(normalized)) return;
      seen.add(normalized);
      images.push({ url: normalized, isMain: images.length === 0 });
    };

    // JSON-LD images
    const jsonImages = residence?.image;
    if (typeof jsonImages === 'string') add(jsonImages);
    if (Array.isArray(jsonImages)) jsonImages.forEach((u) => add(u));

    // OG/Twitter images
    this.extractMetaImages().forEach((img) => add(img.url));

    // Any filestore references in HTML
    const matches = this.html.match(/filestore\/[0-9]+/g) || [];
    matches.forEach((ref) => {
      const url = `https://skarabeewebp.b-cdn.net/${ref}`;
      add(url);
    });

    // Any b-cdn images in HTML
    const cdnMatches = this.html.match(/https?:\/\/[^\"']+b-cdn\.net\/[^\"']+/g) || [];
    cdnMatches.forEach((url) => add(url));

    return images;
  }

  private extractDetailsFromDomCustom(details: Record<string, Record<string, string>>): void {
    const $ = this.$;

    $('tr').each((_, row) => {
      const label = this.cleanText($(row).find('.kenmerklabel').text());
      const value = this.cleanText($(row).find('.kenmerk').text());
      if (!label || !value) return;
      details.Algemeen = details.Algemeen || {};
      details.Algemeen[label] = value;
    });
  }
}
