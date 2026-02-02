import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

type ApifyDatasetItem = {
  url?: string;
  html?: string;
};

@Injectable()
export class ApifyService {
  private readonly logger = new Logger(ApifyService.name);

  private readonly apiKey?: string;
  private readonly actorId: string;
  private readonly timeoutMs: number;
  private readonly useProxy: boolean;

  constructor() {
    this.apiKey = process.env.APIFY_API_KEY;
    this.actorId = process.env.APIFY_ACTOR_ID || 'apify/web-scraper';
    this.timeoutMs = Number.parseInt(process.env.APIFY_TIMEOUT_MS || '60000', 10);
    this.useProxy = process.env.APIFY_USE_PROXY !== 'false';
  }

  isEnabled(): boolean {
    return Boolean(this.apiKey);
  }

  /**
   * Apify `apify/web-scraper` actor üzerinden sayfanın HTML'ini alır.
   * Not: Token asla loglanmaz.
   */
  async fetchHtml(url: string): Promise<string> {
    if (!this.apiKey) {
      throw new Error('APIFY_API_KEY is not set');
    }

    const actorId = this.actorId;
    const startedAt = Date.now();

    // run-sync-get-dataset-items: actor biter bitmez dataset item'ları döner (JSON)
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
      actorId
    )}/run-sync-get-dataset-items?token=${encodeURIComponent(this.apiKey)}&format=json&clean=true`;

    const input = {
      startUrls: [{ url }],
      maxDepth: 0,
      maxPagesPerCrawl: 1,
      maxRequestRetries: 1,
      proxyConfiguration: this.useProxy ? { useApifyProxy: true } : { useApifyProxy: false },
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      pageFunction: `async function pageFunction(context) {
        const { request } = context;
        return {
          url: request.url,
          html: document.documentElement.outerHTML,
        };
      }`,
    };

    try {
      const res = await axios.post<ApifyDatasetItem[]>(endpoint, input, {
        timeout: this.timeoutMs,
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
        headers: {
          'Content-Type': 'application/json',
        },
        validateStatus: () => true,
      });

      const durationMs = Date.now() - startedAt;

      if (res.status < 200 || res.status >= 300) {
        this.logger.warn(
          `Apify fetch failed (actor=${actorId}, status=${res.status}, durationMs=${durationMs})`
        );
        throw new Error(`Apify HTTP ${res.status}`);
      }

      const items = Array.isArray(res.data) ? res.data : [];
      const html = items[0]?.html;

      if (!html || typeof html !== 'string' || html.length < 200) {
        this.logger.warn(
          `Apify returned empty/short HTML (actor=${actorId}, items=${items.length}, durationMs=${durationMs})`
        );
        throw new Error('Apify returned empty HTML');
      }

      this.logger.log(
        `Apify fetched HTML (actor=${actorId}, chars=${html.length}, durationMs=${durationMs})`
      );

      return html;
    } catch (err: any) {
      const msg = err?.message || String(err);
      this.logger.warn(`Apify fetch error (actor=${actorId}): ${msg}`);
      throw err;
    }
  }
}

