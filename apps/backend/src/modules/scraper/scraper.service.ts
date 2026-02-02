/**
 * Scraper Service
 * Handles scraping of real estate listings from various Belgian websites
 */

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import type { Browser, Page } from 'puppeteer';
import axios from 'axios';
import {
  ImmowebExtractor,
  ZimmoExtractor,
  ImmoscoopExtractor,
  HillewaereExtractor,
  HeylenExtractor,
  SweversExtractor,
  EraExtractor,
  RealoExtractor,
  SpottoExtractor,
  TweedehandsExtractor,
  BidditExtractor,
  IKotExtractor,
  NieuwbouwgidsExtractor,
  HuislijnExtractor,
  AirBNBExtractor,
} from './extractors';
import { PlaywrightCrawler, Request } from 'crawlee';
import type { ScrapedListing } from './dto/scraped-listing.dto';
import { ProxyRotationService } from './proxy-rotation.service';
import { CaptchaSolvingService } from './captcha-solving.service';
import { ApifyService } from './apify.service';
import { BrightDataSdkService } from './brightdata-sdk.service';
import { isBelgianRealEstateSite, getSiteCategory } from './belgian-sites.config';

export type ListingSource =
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

puppeteer.use(StealthPlugin());



@Injectable()
export class ScraperService {
  private readonly logger = new Logger(ScraperService.name);
  private browser: Browser | null = null;
  private readonly executablePath?: string;
  private readonly cookiePath?: string;
  private readonly provider: string;
  private readonly providerUrl?: string;
  private readonly scrapingBeeApiKey?: string;
  private readonly scraperApiKey?: string;
  private readonly zenRowsApiKey?: string;
  private readonly userAgent: string;
  private readonly acceptLanguage: string;
  private readonly httpTimeoutMs: number;
  private readonly sessionCounter = new Map<string, number>();

  constructor(
    private readonly proxyRotation: ProxyRotationService,
    private readonly captchaSolver: CaptchaSolvingService,
    private readonly apify: ApifyService,
    private readonly brightDataSdk: BrightDataSdkService,
  ) {
    this.executablePath = this.resolveExecutablePath();
    this.cookiePath = process.env.SCRAPE_COOKIE_PATH;
    this.provider = (process.env.SCRAPE_PROVIDER || 'auto').toLowerCase();
    this.providerUrl = process.env.SCRAPE_PROVIDER_URL;
    this.scrapingBeeApiKey = process.env.SCRAPINGBEE_API_KEY;
    this.scraperApiKey = process.env.SCRAPERAPI_KEY;
    this.zenRowsApiKey = process.env.ZENROWS_API_KEY;
    this.userAgent =
      process.env.SCRAPE_USER_AGENT ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
    this.acceptLanguage = process.env.SCRAPE_ACCEPT_LANGUAGE || 'nl-BE,nl;q=0.9,en;q=0.8';
    this.httpTimeoutMs = Number.parseInt(process.env.SCRAPE_HTTP_TIMEOUT_MS || '25000', 10);
  }

  /**
   * Scrape a listing from URL
   */
  async scrape(url: string): Promise<ScrapedListing> {
    // Check if URL is from a supported Belgian real estate site
    if (!isBelgianRealEstateSite(url)) {
      this.logger.warn(`URL not in whitelist: ${url}`);
      throw new BadRequestException(
        'Unsupported URL. Please provide a URL from a supported Belgian real estate site.'
      );
    }

    const source = this.getSourceFromUrl(url);
    if (!source) {
      throw new BadRequestException(
        'Unsupported URL. Please provide a URL from immoweb.be, zimmo.be, immoscoop.be, hillewaere-vastgoed.be, heylenvastgoed.be, era.be, or swevers.be'
      );
    }

    const siteCategory = getSiteCategory(url);
    this.logger.log(`[${new Date().toISOString()}] 🚀 Initiating scrape for ${source}${siteCategory ? ` (${siteCategory})` : ''}: ${url}`);

    // Generate unique session ID for this request
    const sessionId = `scrape-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.sessionCounter.set(sessionId, 0);

    try {
      const html = await this.fetchPage(url, sessionId);
      let listing = this.extractListing(html, url, source);

      if (source === 'zimmo' && (listing.images.length === 0 || listing.title === 'Untitled Property')) {
        this.logger.warn('Zimmo extraction incomplete, retrying with puppeteer for richer HTML');
        try {
          const fallbackHtml = await this.fetchWithPuppeteer(url, sessionId);
          const fallbackListing = this.extractListing(fallbackHtml, url, source);
          if (fallbackListing.images.length > listing.images.length) {
            listing = fallbackListing;
          }
        } catch (error: any) {
          this.logger.warn(`Zimmo puppeteer retry failed: ${error?.message || error}`);
        }

        if (listing.images.length === 0 && this.apify.isEnabled()) {
          this.logger.warn('Zimmo still has no images, retrying with Apify');
          try {
            const apifyHtml = await this.fetchWithApify(url);
            const apifyListing = this.extractListing(apifyHtml, url, source);
            if (apifyListing.images.length > listing.images.length) {
              listing = apifyListing;
            }
          } catch (error: any) {
            this.logger.warn(`Zimmo Apify retry failed: ${error?.message || error}`);
          }
        }
      }

      this.logger.log(
        `Successfully scraped: ${listing.title} (${listing.images.length} images)`
      );

      // Mark proxy as successful
      this.proxyRotation.markProxySuccess(sessionId);
      this.proxyRotation.resetSession(sessionId);
      this.sessionCounter.delete(sessionId);

      return listing;
    } catch (error: any) {
      // Mark proxy as failed
      this.proxyRotation.markProxyFailed(sessionId);
      this.sessionCounter.delete(sessionId);
      this.logger.error(`Failed to scrape ${url}:`, error);
      throw error;
    }
  }

  /**
   * Determine source from URL
   */
  getSourceFromUrl(url: string): ListingSource | null {
    try {
      const hostname = new URL(url).hostname.toLowerCase();

      if (hostname.includes('immoweb.be')) {
        return 'immoweb';
      }
      if (hostname.includes('zimmo.be')) {
        return 'zimmo';
      }
      if (hostname.includes('immoscoop.be')) {
        return 'immoscoop';
      }
      if (hostname.includes('hillewaere')) {
        return 'hillewaere';
      }
      if (hostname.includes('heylen')) {
        return 'heylen';
      }
      if (hostname.includes('era.be')) {
        return 'era';
      }
      if (hostname.includes('swevers.be')) {
        return 'swevers';
      }
      if (hostname.includes('realo.be')) {
        return 'realo';
      }
      if (hostname.includes('spotto.be')) {
        return 'spotto';
      }
      if (hostname.includes('2dehands.be')) {
        return '2dehands';
      }
      if (hostname.includes('biddit.be')) {
        return 'biddit';
      }
      if (hostname.includes('ikot.be')) {
        return 'ikot';
      }
      if (hostname.includes('nieuwbouwgids.be')) {
        return 'nieuwbouwgids';
      }
      if (hostname.includes('huislijn.be')) {
        return 'huislijn';
      }
      if (hostname.includes('airbnb')) {
        return 'airbnb';
      }

      return null;
    } catch {
      return null;
    }
  }

  /**
   * Validate URL is supported
   */
  isValidUrl(url: string): boolean {
    return this.getSourceFromUrl(url) !== null;
  }

  /**
   * Fetch page HTML using multiple fallback strategies
   */
  private async fetchPage(url: string, sessionId: string): Promise<string> {
    const attempts = this.getFetchAttempts(url, sessionId);
    let lastError: Error | null = null;

    for (const attempt of attempts) {
      try {
        this.logger.log(`[${new Date().toISOString()}] ⬇️  Fetching via ${attempt.name}...`);
        const html = await attempt.fetch(url);
        this.logger.log(`[${new Date().toISOString()}] ✅ Fetched via ${attempt.name}. Length: ${html.length} chars`);

        if (this.isLikelyBotBlock(html, url)) {
          lastError = new Error(`${attempt.name} blocked or returned empty content`);
          this.logger.warn(`Bot block detected for ${attempt.name}, trying next fallback.`);
          this.proxyRotation.markProxyFailed(sessionId);
          continue;
        }

        return html;
      } catch (error: any) {
        const message = error?.message || String(error);
        lastError = new Error(`${attempt.name} failed: ${message}`);
        this.logger.warn(`Fetch via ${attempt.name} failed: ${message}`);
        this.proxyRotation.markProxyFailed(sessionId);
      }
    }

    throw lastError ?? new Error('Failed to fetch page');
  }

  private getFetchAttempts(url: string, sessionId: string): Array<{ name: string; fetch: (url: string) => Promise<string> }> {
    const attempts: Array<{ name: string; fetch: (url: string) => Promise<string> }> = [];

    const add = (name: string, fetch: (url: string) => Promise<string>) => {
      attempts.push({ name, fetch });
    };

    const isImmoweb = url.includes('immoweb.be');
    const isZimmo = url.includes('zimmo.be');
    const isHeylen = url.includes('heylen');
    const useBrightdataWss = Boolean(process.env.BRIGHTDATA_PUPPETEER_WSS);
    const hasProxies = !useBrightdataWss && this.proxyRotation.getStats().totalProxies > 0;

    switch (this.provider) {
      case 'puppeteer':
        add('puppeteer', (target) => this.fetchWithPuppeteer(target, sessionId));
        break;
      case 'crawlee':
        add('crawlee', (target) => this.fetchWithCrawlee(target, sessionId));
        break;
      case 'http':
        add('http', (target) => this.fetchWithAxios(target, sessionId));
        break;
      case 'scrapingbee':
        add('scrapingbee', (target) => this.fetchWithScrapingBee(target));
        break;
      case 'zenrows':
        add('zenrows', (target) => this.fetchWithZenRows(target));
        break;
      case 'scraperapi':
        add('scraperapi', (target) => this.fetchWithScraperAPI(target));
        break;
      case 'custom':
        add('custom', (target) => this.fetchWithCustomProvider(target));
        break;
      case 'brightdata-mcp':
        add('brightdata-mcp', (target) => this.fetchWithBrightDataMCP(target));
        break;
      case 'brightdata-sdk':
        add('brightdata-sdk', (target) => this.fetchWithBrightDataSdk(target));
        break;
      case 'apify':
        add('apify', (target) => this.fetchWithApify(target));
        break;
      case 'auto':
      default:
        // BrightData SDK first - works great for Belgian sites
        if (this.brightDataSdk.isReady()) {
          add('brightdata-sdk', (target) => this.fetchWithBrightDataSdk(target));
        } else {
          this.logger.debug('BrightData SDK not ready, skipping');
        }
        // ScraperAPI for CloudFlare/CloudFront sites (Immoweb, Zimmo)
        if ((isImmoweb || isZimmo) && this.scraperApiKey) {
          add('scraperapi', (target) => this.fetchWithScraperAPI(target));
        }
        // External providers as fallback
        if (this.scrapingBeeApiKey) {
          add('scrapingbee', (target) => this.fetchWithScrapingBee(target));
        }
        if (this.zenRowsApiKey) {
          add('zenrows', (target) => this.fetchWithZenRows(target));
        }
        // Then try local methods with anti-detection
        if (isImmoweb || isZimmo || isHeylen) {
          add('crawlee', (target) => this.fetchWithCrawlee(target, sessionId));
        }
        if (hasProxies) {
          add('puppeteer-with-proxy', (target) => this.fetchWithPuppeteerAndProxy(target, sessionId));
        }
        // For Heylen, try BrightData Puppeteer WSS (browser automation via proxy)
        if (isHeylen && useBrightdataWss) {
          add('brightdata-puppeteer', (target) => this.fetchWithPuppeteerAndProxy(target, sessionId));
        }
        add('puppeteer', (target) => this.fetchWithPuppeteer(target, sessionId));
        add('http', (target) => this.fetchWithAxios(target, sessionId));
        if (this.providerUrl) {
          add('custom', (target) => this.fetchWithCustomProvider(target));
        }
        if (this.apify.isEnabled()) {
          add('apify', (target) => this.fetchWithApify(target));
        }
        // BrightData MCP as final fallback for Belgian sites
        if (isImmoweb || isZimmo || url.includes('immoscoop.be') || isHeylen) {
          add('brightdata-mcp', (target) => this.fetchWithBrightDataMCP(target));
        }
        break;
    }

    return attempts;
  }

  private async fetchWithApify(url: string): Promise<string> {
    // Fallback: Apify actor ile HTML al
    return this.apify.fetchHtml(url);
  }

  private async fetchWithPuppeteer(url: string, sessionId: string): Promise<string> {
    const page = await this.getPage(sessionId);

    try {
      await this.configureInterception(page, url);

      // Set user agent to avoid bot detection
      await page.setUserAgent(this.userAgent);
      if (process.env.SCRAPE_ALLOW_ACCEPT_LANGUAGE === 'true') {
        try {
          await page.setExtraHTTPHeaders({
            'Accept-Language': this.acceptLanguage,
          });
        } catch (error) {
          this.logger.warn('Accept-Language header override failed in puppeteer, continuing without it');
        }
      }

      // Set viewport
      await page.setViewport({ width: 1920, height: 1080 });
      await page.emulateTimezone('Europe/Brussels').catch(() => null);
      await this.applyCookies(page);

      // Navigate with timeout
      await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout: 30000,
      });

      // Wait for content to load
      await this.waitForContent(page);

      // Try to solve captcha if visible
      await this.trySolveCaptcha(page, url);

      // Get full HTML
      const html = await page.content();

      if (url.includes('immoweb.be') && this.isLikelyBotBlock(html, url)) {
        this.logger.warn('Immoweb bot block detected, retrying once with a reload');
        await new Promise(r => setTimeout(r, 1500));
        await page.reload({ waitUntil: 'networkidle2', timeout: 30000 });
        await this.waitForContent(page);
        const retryHtml = await page.content();
        return retryHtml;
      }

      return html;
    } finally {
      // Browser will be reused
    }
  }

  private async fetchWithPuppeteerAndProxy(url: string, sessionId: string): Promise<string> {
    // Use BrightData WSS if available, otherwise use regular proxy rotation
    let proxyUrl: string | null = null;

    if (process.env.BRIGHTDATA_PUPPETEER_WSS) {
      // Use BrightData Puppeteer WSS endpoint
      proxyUrl = process.env.BRIGHTDATA_PUPPETEER_WSS;
    } else {
      // Use regular proxy rotation
      proxyUrl = await this.proxyRotation.getNextProxy(sessionId);
    }

    if (!proxyUrl) {
      return this.fetchWithPuppeteer(url, sessionId);
    }

    this.logger.log(`Using proxy: ${proxyUrl.replace(/:[^:@]+@/, ':****@')}`);

    const page = await this.getPageWithProxy(sessionId, proxyUrl);

    try {
      await this.configureInterception(page, url);

      // Set user agent to avoid bot detection
      await page.setUserAgent(this.userAgent);
      if (process.env.SCRAPE_ALLOW_ACCEPT_LANGUAGE === 'true') {
        try {
          await page.setExtraHTTPHeaders({
            'Accept-Language': this.acceptLanguage,
          });
        } catch (error) {
          this.logger.warn('Accept-Language header override failed in puppeteer, continuing without it');
        }
      }

      // Set viewport
      await page.setViewport({ width: 1920, height: 1080 });
      await page.emulateTimezone('Europe/Brussels').catch(() => null);
      await this.applyCookies(page);

      // Navigate with timeout
      await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout: 30000,
      });

      // Wait for content to load
      await this.waitForContent(page);

      // Try to solve captcha if visible
      await this.trySolveCaptcha(page, url);

      // Get full HTML
      const html = await page.content();

      if (this.isLikelyBotBlock(html, url)) {
        this.logger.warn('Bot block detected with proxy, retrying once with a reload');
        await new Promise(r => setTimeout(r, 1500));
        await page.reload({ waitUntil: 'networkidle2', timeout: 30000 });
        await this.waitForContent(page);
        const retryHtml = await page.content();
        return retryHtml;
      }

      return html;
    } finally {
      // Browser will be reused
    }
  }

  /**
   * Fetch page using Crawlee Playwright (Advanced Stealth)
   * Optimized for Immoweb and Zimmo sites
   */
  private async fetchWithCrawlee(url: string, sessionId: string): Promise<string> {
    this.logger.log(`Using Crawlee for: ${url}`);
    let html = '';
    const userAgent = this.userAgent;
    const acceptLanguage = this.acceptLanguage;

    // Normalize URL - remove trailing slash
    const normalizedUrl = url.replace(/\/+$/, '') || url;

    const crawler = new PlaywrightCrawler({
      maxRequestsPerCrawl: 1,
      headless: true,
      requestHandlerTimeoutSecs: 90,
      maxRequestRetries: 2,
      navigationTimeoutSecs: 30,
      browserPoolOptions: {
        useFingerprints: true,
        maxOpenPagesPerBrowser: 1,
      },
      launchContext: {
        launchOptions: {
          args: [
            '--disable-blink-features=AutomationControlled',
            '--disable-dev-shm-usage',
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-web-security',
            '--disable-features=IsolateOrigins,site-per-process',
          ],
        },
      },
      preNavigationHooks: [
        async ({ page, request }) => {
          try {
            await page.setExtraHTTPHeaders({
              'Accept-Language': acceptLanguage,
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
              'Accept-Encoding': 'gzip, deflate, br',
              'Connection': 'keep-alive',
              'Upgrade-Insecure-Requests': '1',
            });
            await page.setViewportSize({ width: 1920, height: 1080 });
          } catch {
            // ignore header failures
          }
        },
      ],
      async requestHandler({ page, request }) {
        const pageTitle = await page.title().catch(() => 'No title');
        this.logger?.debug(`Crawlee opened: ${pageTitle}`);

        // Wait for page to be ready
        await page.waitForLoadState('domcontentloaded', { timeout: 20000 }).catch(() => {
          this.logger?.warn('DOM content loaded timeout, continuing...');
        });

        await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {
          this.logger?.warn('Network idle timeout, continuing...');
        });

        // Additional wait for dynamic content
        await page.waitForTimeout(3000);

        // Handle cookie consent if visible
        try {
          const consentSelectors = [
            '#uc-btn-accept-banner',
            '#didomi-notice-agree-button',
            'button[id*="accept"]',
            'button[id*="cookie"]',
            '[data-testid*="accept"]',
            '.cookie-consent button',
          ];

          for (const selector of consentSelectors) {
            try {
              const consent = page.locator(selector).first();
              if (await consent.isVisible({ timeout: 2000 }).catch(() => false)) {
                await consent.click();
                await page.waitForTimeout(1000);
                this.logger?.debug('Cookie consent handled');
                break;
              }
            } catch (e) {
              // try next selector
            }
          }
        } catch (e) {
          // ignore cookie consent errors
        }

        // Extra scroll for lazy loading
        await page.evaluate(async () => {
          for (let i = 0; i < 3; i++) {
            window.scrollBy(0, 1000);
            await new Promise(r => setTimeout(r, 1000));
          }
          window.scrollTo(0, 0);
        });

        await page.waitForTimeout(2000);
        html = await page.content();
      },
      failedRequestHandler: ({ request, log, error }) => {
        const errorMsg = (error as any)?.message || 'Unknown error';
        log.error(`Request ${request.url} failed: ${errorMsg}`);
      },
      errorHandler: ({ error, request, log }) => {
        const errorMsg = (error as any)?.message || 'Unknown error';
        log.error(`Crawler error for ${request.url}: ${errorMsg}`);
      },
    });

    // Create Request object for better URL handling
    const request = new Request({
      url: normalizedUrl,
      method: 'GET',
      headers: {
        'User-Agent': userAgent,
        'Accept-Language': acceptLanguage,
      },
    });

    try {
      // Run with timeout protection
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Crawler timeout after 90 seconds')), 90000)
      );

      await Promise.race([crawler.run([request]), timeoutPromise]);
    } catch (error) {
      this.logger.error(`Crawlee timeout or error: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }

    if (!html || this.isLikelyBotBlock(html, normalizedUrl)) {
      this.logger.error('Crawlee also failed to bypass bot detection or returned empty content');
      throw new Error('Bot block detected even with alternative scraper');
    }

    this.logger.log(`Crawlee successfully retrieved ${html.length} chars`);
    return html;
  }

  /**
   * Wait for dynamic content to load
   */
  private async waitForContent(page: Page): Promise<void> {
    const url = page.url();
    this.logger.log(`Waiting for content on url: ${url}`);
    try {

      // Site specific waiting logic
      if (url.includes('zimmo.be')) {
        this.logger.debug('Applying Zimmo specific wait logic');
        await page.waitForSelector('.swiper-slide img, .gallery__image', { timeout: 10000 })
          .then(() => this.logger.debug('Zimmo content likely loaded'))
          .catch(e => this.logger.warn(`Zimmo selector wait failed: ${e.message}`));
      } else if (url.includes('immoweb.be')) {
        // Try to handle cookie consent
        try {
          const consentButton = await page.$('#uc-btn-accept-banner, #didomi-notice-agree-button');
          if (consentButton) {
            await consentButton.click();
            await new Promise(r => setTimeout(r, 1000));
          }
        } catch (e) { /* ignore */ }

        await page.waitForSelector('.classified__title, h1', { timeout: 10000 }).catch(() => null);
      }

      // Wait for common selectors
      await Promise.race([
        page.waitForSelector('h1', { timeout: 5000 }),
        page.waitForSelector('[class*="title"]', { timeout: 5000 }),
        page.waitForSelector('[class*="price"]', { timeout: 5000 }),
      ]).catch(() => null);

      // Additional wait for lazy-loaded images with slower scroll
      await page.evaluate(() => {
        return new Promise<void>((resolve) => {
          let totalHeight = 0;
          const distance = 300; // Smaller chunks
          const timer = setInterval(() => {
            const scrollHeight = document.body.scrollHeight;
            window.scrollBy(0, distance);
            totalHeight += distance;

            // Scroll down and then up a bit to trigger observers
            if (totalHeight >= scrollHeight) {
              clearInterval(timer);
              window.scrollTo(0, 0);
              resolve();
            }
          }, 200); // Slower interval

          // Max scroll time
          setTimeout(() => {
            clearInterval(timer);
            resolve();
          }, 5000); // Longer wait
        });
      });

      // Final stabilization wait
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } catch (e) {
      // Continue even if waiting fails
      this.logger.warn(`Timeout waiting for content: ${e.message}, continuing with available HTML`);
    }
  }

  private async trySolveCaptcha(page: Page, url: string): Promise<boolean> {
    if (!this.captchaSolver.isEnabled()) {
      return false;
    }

    const captcha = await page.evaluate(() => {
      const recaptchaWidget =
        document.querySelector('.g-recaptcha') ||
        document.querySelector('[data-sitekey][data-callback]');
      const recaptchaKey =
        (recaptchaWidget as HTMLElement | null)?.getAttribute('data-sitekey') ||
        (() => {
          const iframe = document.querySelector('iframe[src*=\"recaptcha\"]') as HTMLIFrameElement | null;
          if (!iframe?.src) return null;
          const match = iframe.src.match(/[?&]k=([^&]+)/);
          return match ? decodeURIComponent(match[1]) : null;
        })();

      if (recaptchaKey) {
        return {
          type: 'recaptcha_v2',
          siteKey: recaptchaKey,
          callback: (recaptchaWidget as HTMLElement | null)?.getAttribute('data-callback') || null,
        };
      }

      const hcaptchaWidget =
        document.querySelector('.h-captcha') ||
        document.querySelector('[data-sitekey][data-callback]');
      const hcaptchaKey =
        (hcaptchaWidget as HTMLElement | null)?.getAttribute('data-sitekey') ||
        (() => {
          const iframe = document.querySelector('iframe[src*=\"hcaptcha.com\"]') as HTMLIFrameElement | null;
          if (!iframe?.src) return null;
          const match = iframe.src.match(/[?&]sitekey=([^&]+)/);
          return match ? decodeURIComponent(match[1]) : null;
        })();

      if (hcaptchaKey) {
        return {
          type: 'hcaptcha',
          siteKey: hcaptchaKey,
          callback: (hcaptchaWidget as HTMLElement | null)?.getAttribute('data-callback') || null,
        };
      }

      return null;
    });

    if (!captcha?.siteKey || !captcha.type) {
      return false;
    }

    this.logger.warn(`Captcha detected (${captcha.type}), trying to solve using ${this.captchaSolver.getProvider()}`);

    const result =
      captcha.type === 'hcaptcha'
        ? await this.captchaSolver.solveHCaptcha(captcha.siteKey, url)
        : await this.captchaSolver.solveRecaptchaV2(captcha.siteKey, url);

    if (!result.success || !result.solution) {
      this.logger.warn(`Captcha solve failed: ${result.error || 'unknown error'}`);
      return false;
    }

    await page.evaluate((token, type, callbackName) => {
      const textareaName = type === 'hcaptcha' ? 'h-captcha-response' : 'g-recaptcha-response';
      let textarea = document.querySelector(`textarea[name=\"${textareaName}\"]`) as HTMLTextAreaElement | null;
      if (!textarea) {
        textarea = document.createElement('textarea');
        textarea.name = textareaName;
        textarea.style.display = 'none';
        document.body.appendChild(textarea);
      }
      textarea.value = token;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      textarea.dispatchEvent(new Event('change', { bubbles: true }));

      if (callbackName && typeof (window as any)[callbackName] === 'function') {
        (window as any)[callbackName](token);
      }
    }, result.solution, captcha.type, captcha.callback);

    await new Promise(resolve => setTimeout(resolve, 1500));
    return true;
  }

  /**
   * Extract listing data from HTML
   */
  private extractListing(
    html: string,
    url: string,
    source: ListingSource
  ): ScrapedListing {
    let extractor;

    switch (source) {
      case 'immoweb':
        extractor = new ImmowebExtractor(html, url);
        break;
      case 'zimmo':
        extractor = new ZimmoExtractor(html, url);
        break;
      case 'swevers':
        extractor = new SweversExtractor(html, url);
        break;
      case 'immoscoop':
        extractor = new ImmoscoopExtractor(html, url);
        break;
      case 'hillewaere':
        extractor = new HillewaereExtractor(html, url);
        break;
      case 'heylen':
        extractor = new HeylenExtractor(html, url);
        break;
      case 'era':
        extractor = new EraExtractor(html, url);
        break;
      case 'realo':
        extractor = new RealoExtractor(html, url);
        break;
      case 'spotto':
        extractor = new SpottoExtractor(html, url);
        break;
      case '2dehands':
        extractor = new TweedehandsExtractor(html, url);
        break;
      case 'biddit':
        extractor = new BidditExtractor(html, url);
        break;
      case 'ikot':
        extractor = new IKotExtractor(html, url);
        break;
      case 'nieuwbouwgids':
        extractor = new NieuwbouwgidsExtractor(html, url);
        break;
      case 'huislijn':
        extractor = new HuislijnExtractor(html, url);
        break;
      case 'airbnb':
        extractor = new AirBNBExtractor(html, url);
        break;
      default:
        throw new BadRequestException(`Unsupported source: ${source}`);
    }

    this.logger.debug(`[${new Date().toISOString()}] 🔍 Extracting listing data using ${source} extractor...`);
    const result = extractor.extract();
    this.logger.debug(`[${new Date().toISOString()}] ✨ Extraction complete. Title: "${result.title}"`);
    return result;
  }

  /**
   * Get or create browser page
   */
  private async getPage(sessionId?: string): Promise<Page> {
    if (!this.browser || !this.browser.connected) {
      const wssEndpoint = process.env.BRIGHTDATA_PUPPETEER_WSS;
      if (wssEndpoint) {
        this.browser = await puppeteer.connect({ browserWSEndpoint: wssEndpoint });
      } else {
      const userDataDir = process.env.SCRAPE_USER_DATA_DIR;
      this.browser = await puppeteer.launch({
        headless: true,
        executablePath: this.executablePath,
        // dumpio: true, // debug logging
        args: this.getLaunchArgs(),
        ignoreDefaultArgs: ['--enable-automation'],
        userDataDir: userDataDir || undefined,
      });
      }
    }

    const page = await this.browser.newPage();
    await this.applyStealth(page);

    return page;
  }

  /**
   * Get or create browser page with proxy
   */
  private async getPageWithProxy(sessionId: string, proxyUrl: string): Promise<Page> {
    if (!this.browser || !this.browser.connected) {
      const wssEndpoint = process.env.BRIGHTDATA_PUPPETEER_WSS;
      if (wssEndpoint) {
        this.browser = await puppeteer.connect({ browserWSEndpoint: wssEndpoint });
      } else {
      const userDataDir = process.env.SCRAPE_USER_DATA_DIR;
      this.browser = await puppeteer.launch({
        headless: true,
        executablePath: this.executablePath,
        args: [
          ...this.getLaunchArgs(),
          `--proxy-server=${this.formatProxyForChrome(proxyUrl)}`,
        ],
        ignoreDefaultArgs: ['--enable-automation'],
        userDataDir: userDataDir || undefined,
      });
      }
    }

    const page = await this.browser.newPage();
    await this.applyStealth(page);

    // Set proxy authentication if needed
    const proxyParsed = new URL(proxyUrl);
    if (proxyParsed.username && proxyParsed.password) {
      await page.authenticate({
        username: proxyParsed.username,
        password: proxyParsed.password,
      });
    }

    return page;
  }

  private getLaunchArgs(): string[] {
    const baseArgs = [
      '--no-sandbox',
      '--disable-gpu',
      '--disable-blink-features=AutomationControlled',
    ];
    const proxy = process.env.SCRAPE_PROXY;
    if (proxy) {
      baseArgs.push(`--proxy-server=${this.formatProxyForChrome(proxy)}`);
    }

    if (process.platform === 'darwin' || process.env.PUPPETEER_MINIMAL_ARGS === '1') {
      return baseArgs;
    }

    return [
      ...baseArgs,
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--window-size=1920x1080',
      '--disable-blink-features=AutomationControlled',
    ];
  }

  private resolveExecutablePath(): string | undefined {
    const candidates = [
      process.env.PUPPETEER_EXECUTABLE_PATH,
      process.env.CHROMIUM_PATH,
      process.env.CHROME_BIN,
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium-browser',
      '/usr/bin/chromium',
    ].filter(Boolean) as string[];

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return undefined;
  }

  private formatProxyForChrome(proxyUrl: string): string {
    try {
      const parsed = new URL(proxyUrl);
      const protocol = parsed.protocol || 'http:';
      const port =
        parsed.port ||
        (protocol === 'https:' ? '443' : '80');
      return `${protocol}//${parsed.hostname}:${port}`;
    } catch {
      return proxyUrl;
    }
  }

  private async applyStealth(page: Page): Promise<void> {
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
      Object.defineProperty(navigator, 'languages', {
        get: () => ['nl-BE', 'nl', 'en-US', 'en'],
      });
      Object.defineProperty(navigator, 'plugins', {
        get: () => [1, 2, 3, 4, 5],
      });
      Object.defineProperty(navigator, 'platform', {
        get: () => 'Win32',
      });
      Object.defineProperty(navigator, 'hardwareConcurrency', {
        get: () => 8,
      });
      Object.defineProperty(navigator, 'deviceMemory', {
        get: () => 8,
      });

      // Mimic Chrome runtime object
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).chrome = (window as any).chrome || { runtime: {} };

      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters: PermissionDescriptor) => {
        if (parameters.name === 'notifications') {
          return Promise.resolve({ state: Notification.permission } as PermissionStatus);
        }
        return originalQuery(parameters);
      };

      const getParameter = WebGLRenderingContext.prototype.getParameter;
      WebGLRenderingContext.prototype.getParameter = function (parameter) {
        // UNMASKED_VENDOR_WEBGL
        if (parameter === 37445) return 'Intel Inc.';
        // UNMASKED_RENDERER_WEBGL
        if (parameter === 37446) return 'Intel Iris OpenGL Engine';
        return getParameter.call(this, parameter);
      };
    });
  }

  private async applyCookies(page: Page): Promise<void> {
    if (!this.cookiePath || !fs.existsSync(this.cookiePath)) {
      return;
    }

    try {
      const raw = fs.readFileSync(this.cookiePath, 'utf-8');
      const cookies = JSON.parse(raw);
      if (Array.isArray(cookies) && cookies.length > 0) {
        await page.setCookie(...cookies);
      }
    } catch (error) {
      this.logger.warn(`Failed to load cookies from ${this.cookiePath}: ${error.message}`);
    }
  }

  private async configureInterception(page: Page, url: string): Promise<void> {
    if (url.includes('immoweb.be')) {
      return;
    }

    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const resourceType = request.resourceType();
      if (['font', 'media', 'websocket'].includes(resourceType)) {
        request.abort();
      } else {
        request.continue();
      }
    });
  }

  private async fetchWithAxios(url: string, sessionId: string): Promise<string> {
    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      'Accept-Language': this.acceptLanguage,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    };

    const cookieHeader = this.getCookieHeader(url);
    if (cookieHeader) {
      headers.Cookie = cookieHeader;
    }

    // Try with proxy if available
    const proxyUrl = await this.proxyRotation.getNextProxy(sessionId);
    const axiosConfig: any = {
      headers,
      timeout: this.httpTimeoutMs,
      responseType: 'text',
      validateStatus: () => true,
    };

    if (proxyUrl) {
      // Parse proxy URL for axios
      const proxyParsed = new URL(proxyUrl);
      axiosConfig.proxy = {
        protocol: proxyParsed.protocol.replace(':', ''),
        host: proxyParsed.hostname,
        port: parseInt(proxyParsed.port, 10),
        auth: proxyParsed.username && proxyParsed.password ? {
          username: proxyParsed.username,
          password: proxyParsed.password,
        } : undefined,
      };
      this.logger.log(`Using HTTP proxy: ${proxyParsed.hostname}:${proxyParsed.port}`);
    }

    const response = await axios.get(url, axiosConfig);

    if (response.status >= 400) {
      throw new Error(`HTTP ${response.status}`);
    }

    return typeof response.data === 'string' ? response.data : String(response.data ?? '');
  }

  private async fetchWithScrapingBee(url: string): Promise<string> {
    if (!this.scrapingBeeApiKey) {
      throw new Error('SCRAPINGBEE_API_KEY not configured');
    }

    const params = new URLSearchParams({
      api_key: this.scrapingBeeApiKey,
      url,
      render_js: 'true',
      premium_proxy: 'true',
    });

    const response = await axios.get(`https://app.scrapingbee.com/api/v1/?${params.toString()}`, {
      timeout: this.httpTimeoutMs,
      responseType: 'text',
      headers: {
        'User-Agent': this.userAgent,
      },
      validateStatus: () => true,
    });

    if (response.status >= 400) {
      throw new Error(`ScrapingBee HTTP ${response.status}`);
    }

    return typeof response.data === 'string' ? response.data : String(response.data ?? '');
  }

  private async fetchWithZenRows(url: string): Promise<string> {
    if (!this.zenRowsApiKey) {
      throw new Error('ZENROWS_API_KEY not configured');
    }

    const params = new URLSearchParams({
      apikey: this.zenRowsApiKey,
      url,
      js_render: 'true',
      premium_proxy: 'true',
    });

    const response = await axios.get(`https://api.zenrows.com/v1/?${params.toString()}`, {
      timeout: this.httpTimeoutMs,
      responseType: 'text',
      headers: {
        'User-Agent': this.userAgent,
      },
      validateStatus: () => true,
    });

    if (response.status >= 400) {
      throw new Error(`ZenRows HTTP ${response.status}`);
    }

    return typeof response.data === 'string' ? response.data : String(response.data ?? '');
  }

  private async fetchWithScraperAPI(url: string): Promise<string> {
    if (!this.scraperApiKey) {
      throw new Error('SCRAPERAPI_KEY not configured');
    }

    // ScraperAPI with anti-bot bypass and JavaScript rendering
    // https://api.scraperapi.com/
    const params = new URLSearchParams({
      apikey: this.scraperApiKey,
      url,
      render: 'true', // JavaScript rendering for SPA sites
      anti_bot: 'true', // Anti-bot bypass for CloudFlare/CloudFront
      country_code: 'be', // Belgian proxies
      keep_headers: 'true',
    });

    const response = await axios.get(`https://api.scraperapi.com/?${params.toString()}`, {
      timeout: 60000, // ScraperAPI can take longer with rendering
      responseType: 'text',
      headers: {
        'User-Agent': this.userAgent,
        'Accept-Language': this.acceptLanguage,
      },
      validateStatus: () => true,
    });

    if (response.status >= 400) {
      this.logger.warn(`ScraperAPI returned status ${response.status}: ${response.data?.substring(0, 200)}`);
      throw new Error(`ScraperAPI HTTP ${response.status}`);
    }

    return typeof response.data === 'string' ? response.data : String(response.data ?? '');
  }

  private async fetchWithCustomProvider(url: string): Promise<string> {
    if (!this.providerUrl) {
      throw new Error('SCRAPE_PROVIDER_URL not configured');
    }

    const requestUrl = this.providerUrl.includes('{url}')
      ? this.providerUrl.replace('{url}', encodeURIComponent(url))
      : `${this.providerUrl}${this.providerUrl.includes('?') ? '&' : '?'}url=${encodeURIComponent(url)}`;

    const headers = this.parseHeaderJson(process.env.SCRAPE_PROVIDER_HEADERS);

    const response = await axios.get(requestUrl, {
      timeout: this.httpTimeoutMs,
      responseType: 'text',
      headers: {
        ...headers,
        'User-Agent': this.userAgent,
      },
      validateStatus: () => true,
    });

    if (response.status >= 400) {
      throw new Error(`Custom provider HTTP ${response.status}`);
    }

    return typeof response.data === 'string' ? response.data : String(response.data ?? '');
  }

  /**
   * Fetch page using BrightData MCP Server
   * This uses the BrightData MCP integration for Belgian real estate sites
   *
   * Uses the existing BrightData Puppeteer WSS endpoint for scraping.
   * Falls back to Selenium URL if WSS fails.
   */
  private async fetchWithBrightDataMCP(url: string): Promise<string> {
    this.logger.log(`Using BrightData MCP integration for: ${url}`);

    const wssEndpoint = process.env.BRIGHTDATA_PUPPETEER_WSS;
    const seleniumUrl = process.env.BRIGHTDATA_SELENIUM_URL;

    if (!wssEndpoint && !seleniumUrl) {
      throw new Error('BRIGHTDATA_PUPPETEER_WSS or BRIGHTDATA_SELENIUM_URL not configured');
    }

    try {
      // Try WSS endpoint first (Puppeteer)
      if (wssEndpoint) {
        this.logger.log('Attempting BrightData via Puppeteer WSS...');
        const html = await this.fetchWithPuppeteer(url, 'brightdata-mcp-wss');
        this.logger.log(`BrightData WSS successfully retrieved ${html.length} chars`);
        return html;
      }
    } catch (error: any) {
      const message = error?.message || String(error);
      this.logger.warn(`BrightData WSS failed: ${message}`);

      // Fallback to Selenium URL
      if (seleniumUrl) {
        this.logger.log('Falling back to BrightData Selenium URL...');
        try {
          const html = await this.fetchWithBrightDataSelenium(url);
          this.logger.log(`BrightData Selenium successfully retrieved ${html.length} chars`);
          return html;
        } catch (seleniumError: any) {
          const seleniumMessage = seleniumError?.message || String(seleniumError);
          this.logger.warn(`BrightData Selenium failed: ${seleniumMessage}`);
          throw new Error(`BrightData MCP failed - WSS: ${message}, Selenium: ${seleniumMessage}`);
        }
      }

      throw new Error(`BrightData MCP failed: ${message}`);
    }
  }

  /**
   * Fetch using BrightData Selenium URL (HTTP fallback)
   * This uses Selenium WebDriver via BrightData proxy
   */
  private async fetchWithBrightDataSelenium(url: string): Promise<string> {
    const seleniumUrl = process.env.BRIGHTDATA_SELENIUM_URL;
    if (!seleniumUrl) {
      throw new Error('BRIGHTDATA_SELENIUM_URL not configured');
    }

    this.logger.log(`Using BrightData Selenium proxy for: ${url}`);

    // Extract proxy credentials from Selenium URL
    const urlParsed = new URL(seleniumUrl);
    const proxyHost = urlParsed.hostname;
    const proxyPort = urlParsed.port || '9515';
    const proxyUser = urlParsed.username;
    const proxyPass = urlParsed.password;

    // Create proxy URL for Puppeteer
    const proxyUrl = `http://${proxyHost}:${proxyPort}`;

    // Launch new browser instance with BrightData proxy
    let browser: Browser | null = null;

    try {
      browser = await puppeteer.launch({
        headless: true,
        executablePath: this.executablePath,
        args: [
          ...this.getLaunchArgs(),
          `--proxy-server=${proxyHost}:${proxyPort}`,
        ],
        ignoreDefaultArgs: ['--enable-automation'],
      });

      const page = await browser.newPage();

      // Set proxy authentication
      await page.authenticate({
        username: proxyUser,
        password: proxyPass,
      });

      await this.applyStealth(page);
      await page.setUserAgent(this.userAgent);
      await page.setExtraHTTPHeaders({
        'Accept-Language': this.acceptLanguage,
      });

      await page.setViewport({ width: 1920, height: 1080 });
      await page.emulateTimezone('Europe/Brussels').catch(() => null);

      // Navigate to URL
      await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout: 30000,
      });

      // Wait for content
      await this.waitForContent(page);

      // Get HTML
      const html = await page.content();

      this.logger.log(`BrightData Selenium retrieved ${html.length} chars`);

      return html;
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * Fetch using BrightData SDK (official SDK integration)
   * This uses the official @brightdata/sdk npm package
   * Documentation: https://docs.brightdata.com/api-reference/SDK-JS
   */
  private async fetchWithBrightDataSdk(url: string): Promise<string> {
    this.logger.log(`Using BrightData SDK for: ${url}`);

    if (!this.brightDataSdk.isReady()) {
      throw new Error('BrightData SDK not initialized (missing BRIGHTDATA_API_KEY)');
    }

    try {
      const html = await this.brightDataSdk.scrapeUrl(url, {
        format: 'raw',
        dataFormat: 'html',
        country: 'be',
        method: 'GET',
        timeout: 30000,
      });

      this.logger.log(`BrightData SDK successfully retrieved ${html.length} chars`);
      return html;
    } catch (error: any) {
      const message = error?.message || String(error);
      this.logger.warn(`BrightData SDK failed: ${message}`);
      throw new Error(`BrightData SDK failed: ${message}`);
    }
  }

  private isLikelyBotBlock(html: string, url?: string): boolean {
    const lower = html.toLowerCase();
    const length = html.length;

    // Check for explicit bot detection indicators
    if (lower.includes('datadome')) {
      this.logger.warn('Datadome detected');
      return true;
    }
    if (lower.includes('access denied')) {
      this.logger.warn('Access denied detected');
      return true;
    }

    // Only flag CAPTCHA if we DON'T have valid content
    const hasContent =
      lower.includes('price') ||
      lower.includes('€') ||
      lower.includes('bedroom') ||
      lower.includes('slaapkamer') ||
      lower.includes('m²') ||
      lower.includes('property') ||
      lower.includes('apartment') ||
      lower.includes('huis') ||
      lower.includes('te koop') ||
      (html.match(/<img/g) || []).length > 5; // Has multiple images

    if (lower.includes('captcha')) {
      const isSwevers = typeof url === 'string' && url.includes('swevers.be');
      if (!isSwevers && !hasContent) {
        const strongCaptcha =
          lower.includes('g-recaptcha') ||
          lower.includes('recaptcha') ||
          lower.includes('hcaptcha') ||
          lower.includes('cf-turnstile') ||
          (lower.includes('cloudflare') && !hasContent) || // Allow cloudflare mention if we have content
          lower.includes('datadome') ||
          lower.includes('are you human') ||
          lower.includes('verify you are') ||
          lower.includes('robot check') ||
          lower.includes('bot detection');
        if (strongCaptcha) {
          this.logger.warn('CAPTCHA detected (no valid content)');
          return true;
        }
      }
    }

    // More lenient length check - allow shorter responses if they contain content
    if (length < 2000) {
      this.logger.warn(`Content too short: ${length} chars`);
      return true;
    }
    if (typeof url === 'string' && url.includes('zimmo.be') && length < 10000) {
      this.logger.warn(`Zimmo content too short: ${length} chars`);
      return true;
    }

    // Check if HTML contains actual listing content (not just navigation/footer)
    // hasContent already defined above for CAPTCHA check
    if (!hasContent) {
      this.logger.warn('No listing content found in HTML');
      return true;
    }

    // Check for minimal structure requirements
    const hasImages = lower.includes('img') || lower.includes('image') || lower.includes('photo');
    const hasDescription = lower.includes('description') || lower.includes('beschrijving');

    if (!hasImages && !hasDescription) {
      this.logger.warn('No images or description found');
      return true;
    }

    if (typeof url === 'string' && url.includes('swevers.be')) {
      const hasLdJson = lower.includes('application/ld+json');
      const hasOgImage = lower.includes('og:image');
      if (hasLdJson && hasOgImage) {
        return false;
      }
    }

    return false;
  }

  private parseHeaderJson(raw?: string): Record<string, string> {
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, string>;
      }
    } catch {
      return {};
    }
    return {};
  }

  private getCookieHeader(url: string): string | null {
    if (!this.cookiePath || !fs.existsSync(this.cookiePath)) {
      return null;
    }

    try {
      const raw = fs.readFileSync(this.cookiePath, 'utf-8');
      const cookies = JSON.parse(raw) as Array<{
        name?: string;
        value?: string;
        domain?: string;
      }>;

      if (!Array.isArray(cookies) || cookies.length === 0) {
        return null;
      }

      const hostname = new URL(url).hostname;
      const header = cookies
        .filter((cookie) => {
          if (!cookie?.name || !cookie?.value) return false;
          if (!cookie.domain) return true;
          const domain = cookie.domain.startsWith('.') ? cookie.domain.slice(1) : cookie.domain;
          return hostname === domain || hostname.endsWith(`.${domain}`);
        })
        .map((cookie) => `${cookie.name}=${cookie.value}`)
        .join('; ');

      return header.length > 0 ? header : null;
    } catch (error: any) {
      this.logger.warn(`Failed to parse cookies for HTTP fallback: ${error.message}`);
      return null;
    }
  }

  /**
   * Cleanup browser on module destroy
   */
  async onModuleDestroy(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
