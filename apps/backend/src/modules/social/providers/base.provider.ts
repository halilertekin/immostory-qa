/**
 * Base provider interface for social media platforms
 */

export interface PublishMediaOptions {
  videoUrl: string;
  caption: string;
  hashtags?: string[];
  accessToken: string;
}

export interface PublishMediaResult {
  postId: string;
  postUrl: string;
  status: 'published' | 'failed';
  error?: string;
}

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string[];
}

export interface AuthUrlResult {
  url: string;
  state: string;
}

export interface AccessTokenResult {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  userId?: string;
}

/**
 * Abstract base class for social media providers
 */
export abstract class BaseSocialProvider {
  abstract readonly platform: string;

  /**
   * Generate OAuth authorization URL
   */
  abstract getAuthUrl(config: OAuthConfig, state: string): Promise<AuthUrlResult>;

  /**
   * Exchange authorization code for access token
   */
  abstract getAccessToken(
    code: string,
    config: OAuthConfig,
  ): Promise<AccessTokenResult>;

  /**
   * Publish media to the platform
   */
  abstract publishMedia(options: PublishMediaOptions): Promise<PublishMediaResult>;

  /**
   * Refresh access token if supported
   */
  async refreshAccessToken?(
    refreshToken: string,
    config: OAuthConfig,
  ): Promise<AccessTokenResult>;

  /**
   * Validate access token
   */
  async validateAccessToken?(accessToken: string): Promise<boolean>;
}
