/**
 * Base Extractor
 * Common extraction utilities for all real estate websites
 */

import * as cheerio from 'cheerio';
import type { ScrapedListing, ScrapedImage } from '../dto/scraped-listing.dto';

export abstract class BaseExtractor {
  protected $: cheerio.CheerioAPI;
  protected url: string;
  protected html: string;

  constructor(html: string, url: string) {
    this.$ = cheerio.load(html);
    this.url = url;
    this.html = html;
  }

  /**
   * Extract listing data from HTML
   */
  abstract extract(): ScrapedListing;

  /**
   * Get source type
   */
  abstract getSource():
    | 'immoweb'
    | 'zimmo'
    | 'immoscoop'
    | 'hillewaere'
    | 'heylen'
    | 'swevers'
    | 'era'
    | 'realo'
    | 'spotto'
    | '2dehands'
    | 'biddit'
    | 'ikot'
    | 'nieuwbouwgids'
    | 'huislijn'
    | 'airbnb';

  /**
   * Extract external ID from URL
   */
  abstract extractExternalId(): string;

  /**
   * Clean text by removing extra whitespace
   */
  protected cleanText(text: string | undefined): string {
    if (!text) return '';
    return text.replace(/\s+/g, ' ').trim();
  }

  /**
   * Parse price from text (handles EUR, comma/dot separators)
   */
  protected parsePrice(priceText: string | undefined): number | undefined {
    if (!priceText) return undefined;

    const groups = priceText.match(/\d[\d\s.,]*\d|\d+/g);
    const source = groups && groups.length > 0 ? groups[0] : priceText;

    const stripped = source.replace(/[€$£]/g, '').replace(/\s+/g, '').trim();
    if (!stripped) return undefined;

    const normalized = stripped.replace(/\./g, '').replace(',', '.');
    const price = parseFloat(normalized);
    return isNaN(price) ? undefined : price;
  }

  /**
   * Parse integer from text
   */
  protected parseInt(text: string | undefined): number | undefined {
    if (!text) return undefined;
    const match = text.match(/\d+/);
    if (match) {
      const num = parseInt(match[0], 10);
      return isNaN(num) ? undefined : num;
    }
    return undefined;
  }

  /**
   * Parse area from text (handles m², m2, sqm)
   */
  protected parseArea(text: string | undefined): number | undefined {
    if (!text) return undefined;
    const match = text.match(/([\d.,]+)\s*(?:m²|m2|sqm)/i);
    if (match) {
      const area = parseFloat(match[1].replace(',', '.'));
      return isNaN(area) ? undefined : area;
    }
    return this.parseInt(text);
  }

  /**
   * Determine if listing is for sale or rent
   */
  protected determinePriceType(url: string, text?: string): 'sale' | 'rent' {
    const lowerUrl = url.toLowerCase();
    const lowerText = (text || '').toLowerCase();

    if (
      lowerUrl.includes('/te-huur') ||
      lowerUrl.includes('/a-louer') ||
      lowerUrl.includes('/for-rent') ||
      lowerText.includes('huur') ||
      lowerText.includes('louer') ||
      lowerText.includes('rent') ||
      lowerText.includes('/month') ||
      lowerText.includes('/maand')
    ) {
      return 'rent';
    }
    return 'sale';
  }

  /**
   * Normalize image URL (ensure absolute URL)
   */
  protected normalizeImageUrl(src: string | undefined, baseUrl: string): string | null {
    if (!src) return null;

    try {
      // Already absolute
      if (src.startsWith('http://') || src.startsWith('https://')) {
        return src;
      }
      // Protocol-relative
      if (src.startsWith('//')) {
        return 'https:' + src;
      }
      // Relative URL
      const base = new URL(baseUrl);
      return new URL(src, base.origin).href;
    } catch {
      return null;
    }
  }

  /**
   * Extract images from common patterns
   */
  protected extractImagesFromHtml(selectors?: string[]): ScrapedImage[] {
    const images: ScrapedImage[] = [];
    const seenUrls = new Set<string>();

    if (!selectors || selectors.length === 0) {
      return images;
    }

    for (const selector of selectors) {
      this.$(selector).each((index, el) => {
        const $el = this.$(el);
        const src =
          $el.attr('src') ||
          $el.attr('data-src') ||
          $el.attr('data-lazy-src') ||
          $el.attr('data-original');

        const normalizedUrl = this.normalizeImageUrl(src, this.url);
        if (normalizedUrl && !seenUrls.has(normalizedUrl)) {
          seenUrls.add(normalizedUrl);
          images.push({
            url: normalizedUrl,
            alt: $el.attr('alt') || undefined,
            isMain: index === 0,
          });
        }
      });
    }

    return images;
  }

  /**
   * Extract images from meta tags (OpenGraph, Twitter)
   */
  protected extractMetaImages(): ScrapedImage[] {
    const images: ScrapedImage[] = [];
    const seenUrls = new Set<string>();

    const selectors = [
      'meta[property="og:image"]',
      'meta[name="og:image"]',
      'meta[property="twitter:image"]',
      'meta[name="twitter:image"]',
      'link[rel="image_src"]',
    ];

    for (const selector of selectors) {
      this.$(selector).each((_, el) => {
        const content = this.$(el).attr('content') || this.$(el).attr('href');
        if (content) {
          const normalized = this.normalizeImageUrl(content, this.url);
          if (normalized && !seenUrls.has(normalized)) {
            seenUrls.add(normalized);
            images.push({
              url: normalized,
              isMain: images.length === 0, // Assume first meta image is main
            });
          }
        }
      });
    }

    return images;
  }

  /**
   * Extract postal code from address or city
   */
  protected extractPostalCode(address: string, city: string): string | undefined {
    // Try to extract from address first
    if (address) {
      const match = address.match(/\b(\d{4})\b/);
      if (match) return match[1];
    }
    // Try to extract from city
    if (city) {
      const match = city.match(/\b(\d{4})\b/);
      if (match) return match[1];
    }
    return undefined;
  }

  /**
   * Extract province from city name
   */
  protected extractProvince(city: string): string {
    const cityLower = city.toLowerCase();

    const provinces: Record<string, string> = {
      'antwerpen': 'Antwerpen',
      'limburg': 'Limburg',
      'oost-vlaanderen': 'Oost-Vlaanderen',
      'vlaams-brabant': 'Vlaams-Brabant',
      'west-vlaanderen': 'West-Vlaanderen',
      'henegouwen': 'Henegouwen',
      'luik': 'Liège',
      'luxemburg': 'Luxemburg',
      'namen': 'Namur',
      'waals-brabant': 'Waals-Brabant',
      'brussels': 'Brussels',
    };

    for (const [key, province] of Object.entries(provinces)) {
      if (cityLower.includes(key)) {
        return province;
      }
    }

    return 'Unknown';
  }

  /**
   * Extract key/value detail sections from HTML (e.g. Algemeen/Interieur/Energie)
   */
  protected extractDetailsFromDom(
    knownSectionHeadings: string[] = [
      'algemeen',
      'interieur',
      'buitenkant',
      'faciliteiten',
      'energie',
      'stedenbouw',
      'stedenbouw en risico',
      'stedenbouw en risico\'s',
      'financieel',
      'overzicht',
      'omschrijving',
    ]
  ): Record<string, Record<string, string>> {
    const details: Record<string, Record<string, string>> = {};
    const known = new Set(knownSectionHeadings.map((h) => h.toLowerCase()));

    const addPair = (section: string, label: string, value: string) => {
      const cleanLabel = this.cleanText(label);
      const cleanValue = this.cleanText(value);
      if (!cleanLabel || !cleanValue) return;
      if (cleanLabel.length > 120 || cleanValue.length > 2000) return;
      if (!details[section]) details[section] = {};
      if (details[section][cleanLabel]) return;
      details[section][cleanLabel] = cleanValue;
    };

    const extractPairs = (container: cheerio.Cheerio<any>) => {
      // Tables
      container.find('table').each((_, table) => {
        const $table = this.$(table);
        $table.find('tr').each((__, tr) => {
          const cells = this.$(tr).find('th, td');
          if (cells.length >= 2) {
            addPair('Details', this.$(cells[0]).text(), this.$(cells[1]).text());
          }
        });
      });

      // Definition lists
      container.find('dl').each((_, dl) => {
        const $dl = this.$(dl);
        $dl.find('dt').each((__, dt) => {
          const label = this.$(dt).text();
          const value = this.$(dt).next('dd').text();
          addPair('Details', label, value);
        });
      });

      // List items
      container.find('li').each((_, li) => {
        const $li = this.$(li);
        const spans = $li.find('span');
        if (spans.length >= 2) {
          addPair('Details', this.$(spans[0]).text(), this.$(spans[spans.length - 1]).text());
          return;
        }
        const text = this.cleanText($li.text());
        const separatorIndex = text.indexOf(':');
        if (separatorIndex > 0) {
          const label = text.slice(0, separatorIndex);
          const value = text.slice(separatorIndex + 1);
          addPair('Details', label, value);
        }
      });
    };

    const processContainers = (containers: cheerio.Cheerio<any>, allowUnknown: boolean) => {
      containers.each((_, el) => {
        const $el = this.$(el);
        const headingEl = $el.find('h2, h3, h4').first();
        const heading = this.cleanText(headingEl.text());
        if (!heading) return;

        const normalized = heading.toLowerCase();
        const isKnown = Array.from(known).some((h) => normalized.includes(h));

        const sectionPairs: Record<string, string> = {};
        const addSectionPair = (label: string, value: string) => {
          const cleanLabel = this.cleanText(label);
          const cleanValue = this.cleanText(value);
          if (!cleanLabel || !cleanValue) return;
          if (cleanLabel.length > 120 || cleanValue.length > 2000) return;
          if (sectionPairs[cleanLabel]) return;
          sectionPairs[cleanLabel] = cleanValue;
        };

        // Extract from tables
        $el.find('table tr').each((__, tr) => {
          const cells = this.$(tr).find('th, td');
          if (cells.length >= 2) {
            addSectionPair(this.$(cells[0]).text(), this.$(cells[1]).text());
          }
        });

        // Extract from definition lists
        $el.find('dl dt').each((__, dt) => {
          const label = this.$(dt).text();
          const value = this.$(dt).next('dd').text();
          addSectionPair(label, value);
        });

        // Extract from list items
        $el.find('li').each((__, li) => {
          const $li = this.$(li);
          const spans = $li.find('span');
          if (spans.length >= 2) {
            addSectionPair(this.$(spans[0]).text(), this.$(spans[spans.length - 1]).text());
            return;
          }
          const text = this.cleanText($li.text());
          const separatorIndex = text.indexOf(':');
          if (separatorIndex > 0) {
            addSectionPair(text.slice(0, separatorIndex), text.slice(separatorIndex + 1));
          }
        });

        const hasPairs = Object.keys(sectionPairs).length >= 1;
        if ((isKnown || allowUnknown) && hasPairs) {
          details[heading] = { ...(details[heading] || {}), ...sectionPairs };
        }
      });
    };

    const sections = this.$('section, article');
    processContainers(sections, false);

    if (Object.keys(details).length === 0) {
      processContainers(this.$('div'), true);
    }

    if (Object.keys(details).length === 0) {
      extractPairs(this.$.root());
      if (!details.Details || Object.keys(details.Details).length === 0) {
        delete details.Details;
      }
    }

    return details;
  }
}
