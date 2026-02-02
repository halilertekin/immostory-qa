# Social Media Integration - Phase 3.3

## Overview

Implemented Instagram and Facebook Business API integration for publishing videos from the ImmoStory AI platform to social media platforms.

## Files Created

### Backend Provider Services

1. **`/modules/social/providers/base.provider.ts`**
   - Base provider interface and types
   - `PublishMediaOptions`, `PublishMediaResult`, `OAuthConfig`, `AuthUrlResult`, `AccessTokenResult`
   - `BaseSocialProvider` abstract class

2. **`/modules/social/providers/instagram.provider.ts`**
   - Instagram Graph API v18.0 integration
   - OAuth 2.0 flow with long-lived access tokens (60 days)
   - Media publishing with container-based upload
   - Token refresh validation
   - Automatic container status polling (FINISHED/ERROR/EXPIRED)

3. **`/modules/social/providers/facebook.provider.ts`**
   - Facebook Graph API v18.0 integration
   - OAuth 2.0 flow with long-lived access tokens
   - Facebook Pages API for page access tokens (never expire)
   - Video publishing to Facebook Pages
   - Hashtag support (1-3 recommended)

4. **`/modules/social/providers/index.ts`**
   - Provider exports

## Files Modified

### Backend Social Module

1. **`/modules/social/social.service.ts`** - Major updates:
   - Added `QueueService` and `ConfigService` dependencies
   - Added `InstagramProvider` and `FacebookProvider` instances
   - New `publishToPlatform()` method for direct publishing
   - New `getAuthUrl()` method for OAuth flow
   - New `exchangeCodeForToken()` method
   - New `getFacebookPages()` method
   - New `validateAccessToken()` method
   - Updated `publishPost()` to support immediate publishing or queue publishing

2. **`/modules/social/social.module.ts`**:
   - Added `QueueModule` import

3. **`/modules/social/social.controller.ts`** - New endpoints:
   - `GET /auth/:platform/url` - Get OAuth authorization URL
   - `POST /auth/:platform/callback` - Exchange code for access token
   - `GET /auth/facebook/pages` - Get user's Facebook Pages
   - `POST /auth/:platform/validate` - Validate access token
   - `POST /webhook/publish-complete` - n8n webhook endpoint
   - Updated `POST /posts/:id/publish` with `immediate` query param

## API Endpoints

### OAuth Flow

**Get Authorization URL:**
```http
GET /api/v1/social/auth/:platform/url
```

Returns:
```json
{
  "url": "https://www.instagram.com/oauth/authorize?...",
  "state": "random_state_string"
}
```

**Exchange Code for Token:**
```http
POST /api/v1/social/auth/:platform/callback
Content-Type: application/json

{
  "code": "authorization_code_from_redirect"
}
```

Returns:
```json
{
  "accessToken": "long_lived_token",
  "expiresIn": 5184000,
  "userId": "user_id"
}
```

**Get Facebook Pages:**
```http
GET /api/v1/social/auth/facebook/pages?accessToken=user_token
```

Returns:
```json
[
  {
    "id": "page_id",
    "name": "Page Name",
    "category": "Real Estate",
    "accessToken": "page_access_token_never_expires"
  }
]
```

### Publishing

**Publish Post:**
```http
POST /api/v1/social/posts/:id/publish?immediate=true

{
  "accessToken": "platform_access_token"
}
```

For immediate publishing, pass `immediate=true` and `accessToken` in body.

For scheduled publishing, pass `scheduledAt` query param:
```http
POST /api/v1/social/posts/:id/publish?scheduledAt=2026-01-30T10:00:00Z
```

### Webhook

**Publish Complete Webhook (n8n → Backend):**
```http
POST /api/v1/social/webhook/publish-complete
Content-Type: application/json

{
  "postId": "post_id",
  "status": "published",
  "postUrl": "https://instagram.com/p/...",
  "externalPostId": "platform_post_id"
}
```

## Environment Variables Required

Add to `.env`:

```bash
# Instagram OAuth
INSTAGRAM_CLIENT_ID=your_instagram_app_id
INSTAGRAM_CLIENT_SECRET=your_instagram_app_secret
INSTAGRAM_REDIRECT_URI=https://yourdomain.com/auth/instagram/callback

# Facebook OAuth
FACEBOOK_CLIENT_ID=your_facebook_app_id
FACEBOOK_CLIENT_SECRET=your_facebook_app_secret
FACEBOOK_REDIRECT_URI=https://yourdomain.com/auth/facebook/callback
```

## Instagram Graph API Scopes

Required for Instagram Business publishing:
- `instagram_basic` - Read basic profile data
- `instagram_content_publish` - Publish content
- `pages_show_list` - Get user's pages (for Business accounts)

## Facebook Graph API Scopes

Required for Facebook Page publishing:
- `pages_show_list` - Get user's pages
- `pages_read_engagement` - Read page insights
- `pages_manage_posts` - Create and manage page posts
- `pages_manage_engagement` - Manage page comments

## Architecture

```
┌─────────────┐     OAuth      ┌──────────────┐
│   Frontend  │ ────────────►  │ Instagram/FB │
│             │ ◄──────────── │    APIs       │
└─────────────┘    Token      └──────────────┘
       │
       │ publishPost(immediate=true, accessToken)
       ▼
┌──────────────────────────────────────────┐
│         SocialService                     │
│  ┌─────────────────────────────────────┐ │
│  │  InstagramProvider / FacebookProvider│ │
│  │  - OAuth flow                        │ │
│  │  - Token refresh                    │ │
│  │  - Media publishing                 │ │
│  └─────────────────────────────────────┘ │
└──────────────────────────────────────────┘
       │
       │ publishToPlatform(postId, accessToken)
       ▼
┌──────────────────────────────────────────┐
│       Instagram/Facebook API             │
│  - Container creation (Instagram)        │
│  - Status polling                        │
│  - Publish request                       │
└──────────────────────────────────────────┘
       │
       │ Result (postId, postUrl)
       ▼
┌──────────────────────────────────────────┐
│      Update social_posts table           │
│  - status: published                     │
│  - externalPostId                        │
│  - postUrl                               │
└──────────────────────────────────────────┘
```

## For Scheduled Posts (via RabbitMQ/n8n)

```
┌─────────────┐
│ SocialService│
│              │  publishSocial(postId) to RabbitMQ
│              │ ──────────────────────────►
│              │                            │
│              │  ◄──────────────────────────┤
└──────────────┘                            │
                                             ▼
                                    ┌─────────────┐
                                    │  RabbitMQ   │
                                    │ social-publish│
                                    └─────────────┘
                                             │
                                             │ consume
                                             ▼
                                    ┌─────────────┐
                                    │  n8n workflow│
                                    │  - Wait until│
                                    │    scheduledAt│
                                    │  - Call publishToPlatform│
                                    │  - Send webhook│
                                    └─────────────┘
```

## Token Management

### Instagram
- Short-lived token: 1 hour (from auth code)
- Long-lived token: 60 days (exchanged from short-lived)
- Can be refreshed within 30 days of expiry

### Facebook
- User access token: 60 days
- Page access token: Never expires (use this for publishing)

## Next Steps

1. Create n8n workflow for scheduled post processing
2. Add frontend OAuth flow UI
3. Add social account connection management
4. Implement webhook signature verification
5. Add analytics fetching from platforms
6. Add support for TikTok and YouTube (if needed)

## Testing

### Manual Testing with Facebook Graph API Explorer

1. Go to https://developers.facebook.com/tools/explorer/
2. Select your app and get a user token with required scopes
3. Test calls:
   - Get Pages: `GET /me/accounts?access_token=...`
   - Get Page ID from response, then use page access token for publishing

### Manual Testing with Instagram Graph API

1. Create Instagram Business account
2. Connect to Facebook Page
3. Use Graph API Explorer with Instagram scopes
4. Test container creation and publishing flow
