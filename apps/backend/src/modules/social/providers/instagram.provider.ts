import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import {
  BaseSocialProvider,
  PublishMediaOptions,
  PublishMediaResult,
  AuthUrlResult,
  AccessTokenResult,
  OAuthConfig,
} from './base.provider';

/**
 * Instagram Graph API Provider
 *
 * Documentation: https://developers.facebook.com/docs/instagram-api
 *
 * Uses OAuth 2.0 with long-lived access tokens (60 days)
 */
@Injectable()
export class InstagramProvider extends BaseSocialProvider {
  readonly platform = 'instagram';
  private readonly logger = new Logger(InstagramProvider.name);
  private readonly apiBase = 'https://graph.instagram.com';
  private readonly apiVersion = 'v18.0';
  private axiosInstance: AxiosInstance;

  constructor() {
    super();
    this.axiosInstance = axios.create({
      baseURL: `${this.apiBase}/${this.apiVersion}`,
      timeout: 30000,
    });
  }

  /**
   * Generate Instagram OAuth authorization URL
   *
   * Scopes required:
   * - instagram_basic: Read basic profile data
   * - instagram_content_publish: Publish content
   * - pages_show_list: Get user's pages (for Instagram Business accounts)
   */
  async getAuthUrl(config: OAuthConfig, state: string): Promise<AuthUrlResult> {
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      scope: config.scopes.join(','),
      response_type: 'code',
      state,
    });

    return {
      url: `https://www.instagram.com/oauth/authorize?${params.toString()}`,
      state,
    };
  }

  /**
   * Exchange authorization code for short-lived access token
   * Then exchange for long-lived access token (60 days)
   */
  async getAccessToken(
    code: string,
    config: OAuthConfig,
  ): Promise<AccessTokenResult> {
    try {
      // Step 1: Exchange code for short-lived token
      const shortLivedResponse = await axios.post(
        `${this.apiBase}/oauth/access_token`,
        {
          client_id: config.clientId,
          client_secret: config.clientSecret,
          grant_type: 'authorization_code',
          redirect_uri: config.redirectUri,
          code,
        },
      );

      const { access_token: shortLivedToken, user_id } = shortLivedResponse.data;

      // Step 2: Exchange short-lived for long-lived token (60 days)
      const longLivedResponse = await this.axiosInstance.get(
        `/access_token`,
        {
          params: {
            grant_type: 'ig_exchange_token',
            client_secret: config.clientSecret,
            access_token: shortLivedToken,
          },
        },
      );

      const { access_token, expires_in } = longLivedResponse.data;

      this.logger.log(`Successfully obtained long-lived Instagram token for user ${user_id}`);

      return {
        accessToken: access_token,
        expiresIn: expires_in,
        userId: user_id,
      };
    } catch (error) {
      this.logger.error('Failed to get Instagram access token:', error);
      throw new Error(`Instagram auth failed: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Refresh long-lived access token
   * Can be done within 30 days of expiry to get new 60-day token
   */
  async refreshAccessToken(
    accessToken: string,
    config: OAuthConfig,
  ): Promise<AccessTokenResult> {
    try {
      const response = await this.axiosInstance.get('/access_token', {
        params: {
          grant_type: 'ig_refresh_token',
          access_token: accessToken,
        },
      });

      const { access_token, expires_in } = response.data;

      this.logger.log('Successfully refreshed Instagram access token');

      return {
        accessToken: access_token,
        expiresIn: expires_in,
      };
    } catch (error) {
      this.logger.error('Failed to refresh Instagram access token:', error);
      throw new Error(`Token refresh failed: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Validate access token by getting user info
   */
  async validateAccessToken(accessToken: string): Promise<boolean> {
    try {
      const response = await this.axiosInstance.get('/me', {
        params: {
          fields: 'id,username',
          access_token: accessToken,
        },
      });
      return !!response.data.id;
    } catch (error) {
      this.logger.warn('Instagram access token validation failed:', error);
      return false;
    }
  }

  /**
   * Publish media to Instagram
   *
   * Process:
   * 1. Create media container (video_url + caption)
   * 2. Wait for container to be processed (status: FINISHED)
   * 3. Publish container with ID
   *
   * Note: Instagram Business Account required for publishing
   */
  async publishMedia(options: PublishMediaOptions): Promise<PublishMediaResult> {
    const { videoUrl, caption, hashtags = [], accessToken } = options;

    try {
      // Get user's Instagram Business Account ID
      const userResponse = await this.axiosInstance.get('/me', {
        params: {
          fields: 'id,username,account_type',
          access_token: accessToken,
        },
      });

      const userId = userResponse.data.id;

      if (userResponse.data.account_type !== 'BUSINESS') {
        throw new Error('Instagram Business Account is required for publishing');
      }

      // Format caption with hashtags
      const formattedCaption = this.formatCaption(caption, hashtags);

      this.logger.log(`Creating Instagram media container for user ${userId}`);

      // Step 1: Create media container
      const containerResponse = await this.axiosInstance.post(
        `/${userId}/media`,
        null,
        {
          params: {
            video_url: videoUrl,
            caption: formattedCaption,
            access_token: accessToken,
          },
        },
      );

      const containerId = containerResponse.data.id;

      this.logger.log(`Instagram container created: ${containerId}`);

      // Step 2: Wait for container to be processed (poll status)
      const isReady = await this.waitForContainer(containerId, accessToken);

      if (!isReady) {
        throw new Error('Container processing timed out or failed');
      }

      // Step 3: Publish the container
      this.logger.log(`Publishing Instagram container ${containerId}`);

      const publishResponse = await this.axiosInstance.post(
        `/${userId}/media_publish`,
        null,
        {
          params: {
            creation_id: containerId,
            access_token: accessToken,
          },
        },
      );

      const postId = publishResponse.data.id;

      // Get the permalink (post URL)
      const mediaResponse = await this.axiosInstance.get(`/${postId}`, {
        params: {
          fields: 'permalink,media_type,media_url',
          access_token: accessToken,
        },
      });

      const postUrl = mediaResponse.data.permalink;

      this.logger.log(`Instagram post published successfully: ${postId}`);

      return {
        postId,
        postUrl,
        status: 'published',
      };
    } catch (error) {
      this.logger.error('Failed to publish to Instagram:', error);
      return {
        postId: '',
        postUrl: '',
        status: 'failed',
        error: this.getErrorMessage(error),
      };
    }
  }

  /**
   * Wait for media container to be processed
   * Polls every 2 seconds, max 60 attempts (2 minutes)
   */
  private async waitForContainer(
    containerId: string,
    accessToken: string,
    maxAttempts = 30,
  ): Promise<boolean> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await this.axiosInstance.get(`/${containerId}`, {
          params: {
            fields: 'status_code',
            access_token: accessToken,
          },
        });

        const statusCode = response.data.status_code;

        if (statusCode === 'FINISHED') {
          this.logger.log(`Container ${containerId} processing finished`);
          return true;
        }

        if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
          this.logger.error(`Container ${containerId} failed with status: ${statusCode}`);
          return false;
        }

        // Wait 2 seconds before next poll
        await new Promise((resolve) => setTimeout(resolve, 2000));
      } catch (error) {
        this.logger.error(`Error checking container status: ${this.getErrorMessage(error)}`);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }

    this.logger.warn(`Container ${containerId} processing timed out`);
    return false;
  }

  /**
   * Format caption with hashtags
   * Instagram recommends max 30 hashtags, placed at the end
   */
  private formatCaption(caption: string, hashtags: string[]): string {
    const limitedHashtags = hashtags.slice(0, 30);
    const hashtagsText = limitedHashtags.length > 0
      ? '\n\n' + limitedHashtags.map((tag) => tag.startsWith('#') ? tag : `#${tag}`).join(' ')
      : '';

    return `${caption}${hashtagsText}`;
  }

  /**
   * Extract error message from axios error or generic error
   */
  private getErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error) && error.response?.data) {
      const data = error.response.data as Record<string, unknown>;
      const fbError = data.error as Record<string, unknown> | undefined;
      return (fbError?.message as string) || (data.message as string)?.toString() || 'Unknown error';
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Unknown error occurred';
  }
}
