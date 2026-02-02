/**
 * Proxy Rotation Service
 * Manages rotating proxy servers for web scraping to avoid bot detection
 */

import { Injectable, Logger } from '@nestjs/common';

export interface ProxyConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  protocol?: 'http' | 'https' | 'socks5';
}

export interface ProxySession {
  proxy: ProxyConfig;
  useCount: number;
  lastUsed: Date;
  failedAttempts: number;
}

@Injectable()
export class ProxyRotationService {
  private readonly logger = new Logger(ProxyRotationService.name);
  private proxies: ProxyConfig[] = [];
  private sessions: Map<string, ProxySession> = new Map();
  private currentIndex = 0;
  private readonly maxRetries = 3;
  private readonly cooldownMs = 30000; // 30 seconds cooldown for failed proxies
  private readonly maxUsesPerSession = 10; // Rotate after N uses

  constructor() {
    this.loadProxiesFromEnv();
  }

  /**
   * Load proxy configuration from environment variables
   * Supports multiple formats:
   * - Single proxy: SCRAPE_PROXY=http://user:pass@host:port
   * - Multiple proxies: SCRAPE_PROXIES=["http://proxy1","http://proxy2"]
   * - Proxy file: SCRAPE_PROXY_FILE=/path/to/proxies.txt
   */
  private loadProxiesFromEnv(): void {
    // Try single proxy first
    const singleProxy = process.env.SCRAPE_PROXY;
    if (singleProxy) {
      try {
        this.proxies.push(this.parseProxyString(singleProxy));
        this.logger.log(`Loaded single proxy from SCRAPE_PROXY`);
      } catch (error) {
        this.logger.warn(`Failed to parse SCRAPE_PROXY: ${error.message}`);
      }
    }

    // Try multiple proxies
    const proxiesJson = process.env.SCRAPE_PROXIES;
    if (proxiesJson) {
      try {
        const proxyArray = JSON.parse(proxiesJson);
        if (Array.isArray(proxyArray)) {
          for (const proxyStr of proxyArray) {
            try {
              this.proxies.push(this.parseProxyString(proxyStr));
            } catch (error) {
              this.logger.warn(`Failed to parse proxy: ${proxyStr}`);
            }
          }
          this.logger.log(`Loaded ${this.proxies.length} proxies from SCRAPE_PROXIES`);
        }
      } catch (error) {
        this.logger.warn(`Failed to parse SCRAPE_PROXIES JSON: ${error.message}`);
      }
    }

    // Try proxy file
    const proxyFile = process.env.SCRAPE_PROXY_FILE;
    if (proxyFile && require('fs').existsSync(proxyFile)) {
      try {
        const content = require('fs').readFileSync(proxyFile, 'utf-8');
        const lines = content.split('\n').filter(line => line.trim() && !line.startsWith('#'));
        for (const line of lines) {
          try {
            this.proxies.push(this.parseProxyString(line.trim()));
          } catch (error) {
            this.logger.warn(`Failed to parse proxy from file: ${line.trim()}`);
          }
        }
        this.logger.log(`Loaded proxies from file: ${proxyFile}`);
      } catch (error) {
        this.logger.warn(`Failed to read proxy file: ${error.message}`);
      }
    }

    if (this.proxies.length === 0) {
      this.logger.warn('No proxies configured, running without proxy rotation');
    } else {
      this.logger.log(`Proxy rotation enabled with ${this.proxies.length} proxies`);
    }
  }

  /**
   * Parse proxy string in format: protocol://user:pass@host:port
   */
  private parseProxyString(proxyStr: string): ProxyConfig {
    const url = new URL(proxyStr.trim());

    return {
      protocol: (url.protocol.replace(':', '') as 'http' | 'https' | 'socks5') || 'http',
      host: url.hostname,
      port: parseInt(url.port, 10) || (url.protocol === 'https:' ? 443 : 80),
      username: url.username || undefined,
      password: url.password || undefined,
    };
  }

  /**
   * Get next available proxy with rotation logic
   */
  async getNextProxy(sessionId?: string): Promise<string | null> {
    if (this.proxies.length === 0) {
      return null;
    }

    const now = Date.now();
    let attempts = 0;
    let proxyConfig: ProxyConfig | null = null;

    while (attempts < this.maxRetries && !proxyConfig) {
      const config = this.proxies[this.currentIndex];
      const sessionKey = sessionId || 'default';
      const session = this.sessions.get(sessionKey) || {
        proxy: config,
        useCount: 0,
        lastUsed: new Date(),
        failedAttempts: 0,
      };

      // Check if proxy should be skipped
      const timeSinceLastUse = now - session.lastUsed.getTime();
      const isCooldown = session.failedAttempts > 0 && timeSinceLastUse < this.cooldownMs;
      const isExhausted = session.useCount >= this.maxUsesPerSession;

      if (isCooldown || isExhausted) {
        // Move to next proxy
        this.currentIndex = (this.currentIndex + 1) % this.proxies.length;
        attempts++;
        continue;
      }

      proxyConfig = config;
      session.useCount++;
      session.lastUsed = new Date();
      this.sessions.set(sessionKey, session);

      // Rotate for next use
      this.currentIndex = (this.currentIndex + 1) % this.proxies.length;
    }

    if (!proxyConfig) {
      this.logger.warn('No healthy proxies available, using last resort');
      proxyConfig = this.proxies[Math.floor(Math.random() * this.proxies.length)];
    }

    // Format proxy URL for Puppeteer
    const auth = proxyConfig.username && proxyConfig.password
      ? `${proxyConfig.username}:${proxyConfig.password}@`
      : '';
    return `${proxyConfig.protocol || 'http'}://${auth}${proxyConfig.host}:${proxyConfig.port}`;
  }

  /**
   * Mark proxy as failed (backoff strategy)
   */
  markProxyFailed(sessionId?: string): void {
    const sessionKey = sessionId || 'default';
    const session = this.sessions.get(sessionKey);

    if (session) {
      session.failedAttempts++;
      this.sessions.set(sessionKey, session);
      this.logger.debug(`Proxy marked as failed (${session.failedAttempts} attempts)`);
    }
  }

  /**
   * Mark proxy as successful (reset failure count)
   */
  markProxySuccess(sessionId?: string): void {
    const sessionKey = sessionId || 'default';
    const session = this.sessions.get(sessionKey);

    if (session) {
      session.failedAttempts = 0;
      this.sessions.set(sessionKey, session);
    }
  }

  /**
   * Reset session statistics
   */
  resetSession(sessionId?: string): void {
    const sessionKey = sessionId || 'default';
    this.sessions.delete(sessionKey);
    this.logger.debug(`Session ${sessionKey} reset`);
  }

  /**
   * Get proxy statistics
   */
  getStats(): { totalProxies: number; activeSessions: number; currentIndex: number } {
    return {
      totalProxies: this.proxies.length,
      activeSessions: this.sessions.size,
      currentIndex: this.currentIndex,
    };
  }
}
