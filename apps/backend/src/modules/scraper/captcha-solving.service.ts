/**
 * CAPTCHA Solving Service
 * Integrates with CAPTCHA solving services to bypass bot detection
 */

import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

export type CaptchaType = 'recaptcha_v2' | 'recaptcha_v3' | 'hcaptcha' | 'image' | 'funcaptcha';

export interface SolveResult {
  success: boolean;
  solution?: string;
  error?: string;
  taskId?: string;
}

@Injectable()
export class CaptchaSolvingService {
  private readonly logger = new Logger(CaptchaSolvingService.name);
  private readonly apiKey: string | undefined;
  private readonly provider: '2captcha' | 'anticaptcha' | 'capmonster' | 'capsolver';
  private readonly timeoutMs = 120000; // 2 minutes max

  constructor() {
    // Try multiple API key environment variables
    this.apiKey =
      process.env.TWOCAPTCHA_API_KEY ||
      process.env.ANTICAPTCHA_API_KEY ||
      process.env.CAPMONSTER_API_KEY ||
      process.env.CAPSOLVER_API_KEY;

    // Determine provider based on which API key is set
    if (process.env.TWOCAPTCHA_API_KEY) {
      this.provider = '2captcha';
    } else if (process.env.ANTICAPTCHA_API_KEY) {
      this.provider = 'anticaptcha';
    } else if (process.env.CAPMONSTER_API_KEY) {
      this.provider = 'capmonster';
    } else if (process.env.CAPSOLVER_API_KEY) {
      this.provider = 'capsolver';
    } else {
      this.provider = '2captcha'; // Default
    }

    if (!this.apiKey) {
      this.logger.warn('CAPTCHA solving API key not configured, CAPTCHA solving disabled');
    } else {
      this.logger.log(`CAPTCHA solving enabled with provider: ${this.provider}`);
    }
  }

  isEnabled(): boolean {
    return Boolean(this.apiKey);
  }

  getProvider(): string {
    return this.provider;
  }

  /**
   * Solve ReCAPTCHA v2
   */
  async solveRecaptchaV2(siteKey: string, pageUrl: string): Promise<SolveResult> {
    if (!this.apiKey) {
      return { success: false, error: 'CAPTCHA solving not configured' };
    }

    try {
      this.logger.log(`Solving ReCAPTCHA v2 for ${pageUrl}`);

      // Create task
      const taskId = await this.createTask({
        type: 'RecaptchaV2TaskProxyless',
        websiteURL: pageUrl,
        websiteKey: siteKey,
      });

      if (!taskId) {
        return { success: false, error: 'Failed to create CAPTCHA task' };
      }

      // Wait for solution
      const solution = await this.waitForSolution(taskId);
      return solution;
    } catch (error: any) {
      this.logger.error(`ReCAPTCHA v2 solving failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Solve ReCAPTCHA v3
   */
  async solveRecaptchaV3(siteKey: string, pageUrl: string, action: string = 'verify'): Promise<SolveResult> {
    if (!this.apiKey) {
      return { success: false, error: 'CAPTCHA solving not configured' };
    }

    try {
      this.logger.log(`Solving ReCAPTCHA v3 for ${pageUrl} (action: ${action})`);

      const taskId = await this.createTask({
        type: 'RecaptchaV3TaskProxyless',
        websiteURL: pageUrl,
        websiteKey: siteKey,
        pageAction: action,
        minScore: 0.3, // Accept lower scores for scraping
      });

      if (!taskId) {
        return { success: false, error: 'Failed to create CAPTCHA task' };
      }

      const solution = await this.waitForSolution(taskId);
      return solution;
    } catch (error: any) {
      this.logger.error(`ReCAPTCHA v3 solving failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Solve hCaptcha
   */
  async solveHCaptcha(siteKey: string, pageUrl: string): Promise<SolveResult> {
    if (!this.apiKey) {
      return { success: false, error: 'CAPTCHA solving not configured' };
    }

    try {
      this.logger.log(`Solving hCaptcha for ${pageUrl}`);

      const taskId = await this.createTask({
        type: 'HCaptchaTaskProxyless',
        websiteURL: pageUrl,
        websiteKey: siteKey,
      });

      if (!taskId) {
        return { success: false, error: 'Failed to create CAPTCHA task' };
      }

      const solution = await this.waitForSolution(taskId);
      return solution;
    } catch (error: any) {
      this.logger.error(`hCaptcha solving failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Solve image CAPTCHA (text-based)
   */
  async solveImageCaptcha(imageBase64: string): Promise<SolveResult> {
    if (!this.apiKey) {
      return { success: false, error: 'CAPTCHA solving not configured' };
    }

    try {
      this.logger.log('Solving image CAPTCHA');

      const taskId = await this.createTask({
        type: 'ImageToTextTask',
        body: imageBase64,
      });

      if (!taskId) {
        return { success: false, error: 'Failed to create CAPTCHA task' };
      }

      const solution = await this.waitForSolution(taskId);
      return solution;
    } catch (error: any) {
      this.logger.error(`Image CAPTCHA solving failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Create CAPTCHA solving task
   */
  private async createTask(taskData: Record<string, unknown>): Promise<string | null> {
    const endpoint = this.getEndpoint('createTask');
    const normalizedTask = this.normalizeTaskForProvider(taskData);

    try {
      const response = await axios.post(
        endpoint,
        {
          clientKey: this.apiKey,
          task: normalizedTask,
          softId: 0, // Optional: developer ID
        },
        {
          timeout: 30000,
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        }
      );

      if (response.data.errorId === 0 && response.data.taskId) {
        this.logger.debug(`CAPTCHA task created: ${response.data.taskId}`);
        return response.data.taskId.toString();
      } else {
        this.logger.error(`Failed to create task: ${JSON.stringify(response.data)}`);
        return null;
      }
    } catch (error: any) {
      this.logger.error(`Failed to create CAPTCHA task: ${error.message}`);
      return null;
    }
  }

  private normalizeTaskForProvider(task: Record<string, unknown>): Record<string, unknown> {
    if (this.provider !== 'capsolver') {
      return task;
    }

    const type = String(task.type || '');
    const typeMap: Record<string, string> = {
      RecaptchaV2TaskProxyless: 'ReCaptchaV2TaskProxyLess',
      RecaptchaV3TaskProxyless: 'ReCaptchaV3TaskProxyLess',
      HCaptchaTaskProxyless: 'HCaptchaTaskProxyLess',
    };

    if (!type || !typeMap[type]) {
      return task;
    }

    return {
      ...task,
      type: typeMap[type],
    };
  }

  /**
   * Wait for CAPTCHA solution
   */
  private async waitForSolution(taskId: string): Promise<SolveResult> {
    const endpoint = this.getEndpoint('getTaskResult');
    const startTime = Date.now();

    while (Date.now() - startTime < this.timeoutMs) {
      try {
        const response = await axios.post(
          endpoint,
          {
            clientKey: this.apiKey,
            taskId: parseInt(taskId, 10),
          },
          {
            timeout: 10000,
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
            },
          }
        );

        if (response.data.errorId === 0) {
          if (response.data.status === 'ready') {
            this.logger.log(`CAPTCHA solved: ${taskId}`);
            return {
              success: true,
              solution: this.extractSolution(response.data.solution),
              taskId,
            };
          } else if (response.data.status === 'processing') {
            // Still processing, wait and retry
            await new Promise(resolve => setTimeout(resolve, 2000));
            continue;
          }
        } else {
          this.logger.error(`Error checking task status: ${JSON.stringify(response.data)}`);
          return { success: false, error: response.data.errorDescription || 'Unknown error' };
        }
      } catch (error: any) {
        this.logger.error(`Failed to check task status: ${error.message}`);
        // Continue retrying
      }

      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    return { success: false, error: 'CAPTCHA solving timeout' };
  }

  /**
   * Extract solution from response
   */
  private extractSolution(solution: Record<string, unknown>): string {
    if (solution.gRecaptchaResponse) {
      return solution.gRecaptchaResponse as string;
    }
    if (solution.token) {
      return solution.token as string;
    }
    if (solution.text) {
      return solution.text as string;
    }
    return JSON.stringify(solution);
  }

  /**
   * Get API endpoint for provider
   */
  private getEndpoint(action: 'createTask' | 'getTaskResult'): string {
    const baseUrl = 'https://api.2captcha.com';

    switch (this.provider) {
      case '2captcha':
        return `${baseUrl}/${action}`;
      case 'anticaptcha':
        return `https://api.anti-captcha.com/${action}`;
      case 'capmonster':
        return 'https://api.capmonster.cloud/${action}';
      case 'capsolver':
        return `https://api.capsolver.com/${action}`;
      default:
        return `${baseUrl}/${action}`;
    }
  }

  /**
   * Get account balance
   */
  async getBalance(): Promise<number> {
    if (!this.apiKey) {
      return 0;
    }

    try {
      const endpoint = this.getEndpoint('getTaskResult');
      const response = await axios.post(
        endpoint,
        { clientKey: this.apiKey, action: 'getBalance' },
        { timeout: 10000 }
      );

      if (response.data.errorId === 0) {
        return parseFloat(response.data.balance || '0');
      }
    } catch (error: any) {
      this.logger.error(`Failed to get balance: ${error.message}`);
    }

    return 0;
  }
}
