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
 * Facebook Graph API Provider
 *
 * Documentation: https://developers.facebook.com/docs/graph-api
 *
 * Uses OAuth 2.0 with long-lived access tokens (60 days)
 * For Pages: Use Page Access Tokens which don't expire
 */
@Injectable()
export class FacebookProvider extends BaseSocialProvider {
  readonly platform = 'facebook';
  private readonly logger = new Logger(FacebookProvider.name);
  private readonly apiBase = 'https://graph.facebook.com';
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
   * Generate Facebook OAuth authorization URL
   *
   * Scopes required:
   * - pages_show_list: Get user's pages
   * - pages_read_engagement: Read page insights
   * - pages_manage_posts: Create and manage page posts
   * - pages_manage_engagement: Manage page comments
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
      url: `https://www.facebook.com/v18.0/dialog/oauth?${params.toString()}`,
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
        null,
        {
          params: {
            client_id: config.clientId,
            client_secret: config.clientSecret,
            redirect_uri: config.redirectUri,
            code,
          },
        },
      );

      const { access_token: shortLivedToken } = shortLivedResponse.data;

      // Step 2: Exchange short-lived for long-lived token (60 days)
      const longLivedResponse = await this.axiosInstance.get(
        '/oauth/access_token',
        {
          params: {
            grant_type: 'fb_exchange_token',
            client_id: config.clientId,
            client_secret: config.clientSecret,
            fb_exchange_token: shortLivedToken,
          },
        },
      );

      const { access_token, expires_in } = longLivedResponse.data;

      // Get user ID
      const userResponse = await this.axiosInstance.get('/me', {
        params: {
          fields: 'id,name',
          access_token: access_token,
        },
      });

      const userId = userResponse.data.id;

      this.logger.log(`Successfully obtained long-lived Facebook token for user ${userId}`);

      return {
        accessToken: access_token,
        expiresIn: expires_in,
        userId,
      };
    } catch (error) {
      this.logger.error('Failed to get Facebook access token:', error);
      throw new Error(`Facebook auth failed: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Get user's Facebook Pages with their access tokens
   * Page access tokens don't expire and should be used for publishing
   */
  async getUserPages(userAccessToken: string): Promise<
    Array<{
      id: string;
      name: string;
      category: string;
      accessToken: string;
    }>
  > {
    try {
      const response = await this.axiosInstance.get('/me/accounts', {
        params: {
          access_token: userAccessToken,
          fields: 'id,name,category,access_token',
        },
      });

      return response.data.data.map((page: Record<string, string>) => ({
        id: page.id,
        name: page.name,
        category: page.category,
        accessToken: page.access_token,
      }));
    } catch (error) {
      this.logger.error('Failed to get Facebook pages:', error);
      throw new Error(`Failed to get pages: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Refresh long-lived access token
   */
  async refreshAccessToken(
    accessToken: string,
    config: OAuthConfig,
  ): Promise<AccessTokenResult> {
    try {
      const response = await this.axiosInstance.get('/oauth/access_token', {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: config.clientId,
          client_secret: config.clientSecret,
          fb_exchange_token: accessToken,
        },
      });

      const { access_token, expires_in } = response.data;

      this.logger.log('Successfully refreshed Facebook access token');

      return {
        accessToken: access_token,
        expiresIn: expires_in,
      };
    } catch (error) {
      this.logger.error('Failed to refresh Facebook access token:', error);
      throw new Error(`Token refresh failed: ${this.getErrorMessage(error)}`);
    }
  }

  /**
   * Validate access token
   */
  async validateAccessToken(accessToken: string): Promise<boolean> {
    try {
      const response = await this.axiosInstance.get('/me', {
        params: {
          fields: 'id,name',
          access_token: accessToken,
        },
      });
      return !!response.data.id;
    } catch (error) {
      this.logger.warn('Facebook access token validation failed:', error);
      return false;
    }
  }

  /**
   * Publish video to Facebook Page
   *
   * Note: This publishes to a Facebook Page, not a user profile
   * Page access token is required (never expires)
   */
  async publishMedia(options: PublishMediaOptions): Promise<PublishMediaResult> {
    const { videoUrl, caption, hashtags = [], accessToken } = options;

    try {
      // Get page ID from access token (it's a page access token)
      const pageResponse = await this.axiosInstance.get('/me', {
        params: {
          fields: 'id,name',
          access_token: accessToken,
        },
      });

      const pageId = pageResponse.data.id;

      // Format caption with hashtags
      const formattedCaption = this.formatCaption(caption, hashtags);

      this.logger.log(`Publishing video to Facebook page ${pageId}`);

      // Step 1: Create video upload session
      const uploadResponse = await this.axiosInstance.post(
        `/${pageId}/videos`,
        null,
        {
          params: {
            upload_phase: 'start',
            file_url: videoUrl,
            access_token: accessToken,
          },
        },
      );

      const videoId = uploadResponse.data.video_id;
      this.logger.log(`Facebook video upload started: ${videoId}`);

      // Step 2: Wait for upload to complete and publish
      // Note: Facebook processes large videos asynchronously
      // For immediate publishing, we can add the description during upload
      const publishResponse = await this.axiosInstance.post(
        `/${pageId}/videos`,
        null,
        {
          params: {
            file_url: videoUrl,
            description: formattedCaption,
            access_token: accessToken,
            published: true, // Immediately publish
          },
        },
      );

      const postId = publishResponse.data.id;

      // Get the post URL
      const postResponse = await this.axiosInstance.get(`/${postId}`, {
        params: {
          fields: 'permalink_url,object_id',
          access_token: accessToken,
        },
      });

      const postUrl = postResponse.data.permalink_url;

      this.logger.log(`Facebook video published successfully: ${postId}`);

      return {
        postId,
        postUrl,
        status: 'published',
      };
    } catch (error) {
      this.logger.error('Failed to publish to Facebook:', error);
      return {
        postId: '',
        postUrl: '',
        status: 'failed',
        error: this.getErrorMessage(error),
      };
    }
  }

  /**
   * Format caption with hashtags
   * Facebook recommends 1-3 hashtags for best engagement
   */
  private formatCaption(caption: string, hashtags: string[]): string {
    const limitedHashtags = hashtags.slice(0, 3);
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
      return (fbError?.message as string) || data.message?.toString() || 'Unknown error';
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Unknown error occurred';
  }
}
