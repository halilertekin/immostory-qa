# DakDak Web - Next.js 16 Frontend

Frontend application for the DakDak real estate automation platform. Built with Next.js 16, React 19, and Tailwind CSS 4.

## Overview

The web app is a multi-language (English/Dutch) Next.js application that provides:
- User authentication and authorization
- Real estate listing browsing and search
- Video generation from listing URLs (with optional avatar narrator)
- Social media post management
- Responsive design with modern UI

## Technology Stack

- **Framework**: Next.js 16 (App Router)
- **UI**: React 19
- **Language**: TypeScript 5
- **Styling**: Tailwind CSS 4
- **State**: Zustand
- **Testing**: Vitest (unit), Playwright (E2E)
- **i18n**: Custom implementation with JSON files

## Development Commands

Run from `/Users/halil/code/habil/dakdak/apps/web`:

```bash
# Development
npm run dev           # Start dev server (http://localhost:3001)
npm run build        # Build for production
npm run start        # Start production server

# Testing
npm run test         # Run unit tests (Vitest)
npm run test:ui      # Vitest UI
npm run test:e2e     # Run E2E tests (Playwright)
npm run test:e2e:ui  # Playwright UI

# Code Quality
npm run lint         # ESLint
npm run typecheck    # TypeScript validation
```

## Start Script (Standard)

```bash
./start.sh dev            # Development modunda baslat
./start.sh prod           # Production modunda baslat
./start.sh up [mod]       # Docker Compose ile baslat
./start.sh down [mod]     # Docker Compose durdur
./start.sh restart [mod]  # Yeniden baslat
./start.sh logs [mod]     # Loglari goster
./start.sh status         # Durum kontrolu
./start.sh build          # Production build
./start.sh test           # Testleri calistir
./start.sh rebuild        # Cache olmadan rebuild
./start.sh cleanup        # Cache temizligi
./start.sh lint           # ESLint calistir
./start.sh format         # Prettier formatla
```

## Project Structure

```
apps/web/
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── [lang]/               # Localized routes
│   │   │   ├── layout.tsx       # Language layout
│   │   │   ├── page.tsx         # Home page
│   │   │   ├── auth/            # Auth routes (login, register)
│   │   │   ├── listings/        # Listing routes
│   │   │   ├── videos/          # Video routes
│   │   │   ├── jobs/            # Job routes
│   │   │   └── social/          # Social media routes
│   │   ├── api/                 # API routes (if any)
│   │   ├── layout.tsx           # Root layout
│   │   └── globals.css          # Global styles
│   ├── components/              # React components
│   │   ├── Navbar.tsx           # Navigation
│   │   ├── Footer.tsx           # Footer
│   │   └── ...                  # Other components
│   ├── lib/                     # Utilities and libraries
│   │   ├── api.ts               # API client
│   │   ├── i18n/                # Internationalization
│   │   │   ├── index.ts         # i18n config & utils
│   │   │   ├── en.json          # English translations
│   │   │   ├── nl.json          # Dutch translations
│   │   │   ├── client.ts        # Client-side hook
│   │   │   ├── server.ts        # Server-side function
│   │   │   └── use-translation.ts
│   │   └── types.ts             # Shared types
│   ├── proxy.ts                 # Next.js proxy (i18n routing)
│   └── ...                      # Other files
├── public/                      # Static assets
├── next.config.ts              # Next.js configuration
├── tailwind.config.ts          # Tailwind configuration
├── vitest.config.mjs           # Vitest configuration
├── playwright.config.ts        # Playwright configuration
└── tsconfig.json               # TypeScript configuration
```

## Key Configuration Files

### Next.js Configuration (`next.config.ts`)

```typescript
const nextConfig: NextConfig = {
  // Disable telemetry in production
  ...(process.env.NODE_ENV === 'production' && {
    output: 'standalone',
  }),
};
```

**Production**: Standalone output for containerized deployment

### Next.js Proxy (Middleware Migration)

**CRITICAL**: Next.js 16+ uses `proxy.ts` instead of deprecated `middleware.ts`.

**Migration Rules**:
- ✅ **ALWAYS** use `proxy.ts` file name (not `middleware.ts`)
- ✅ **ALWAYS** export function as `proxy()` (not `middleware()`)
- ✅ **ALWAYS** keep `export const config` with matcher patterns
- ✅ **NEVER** use `middleware.ts` convention (deprecated in Next.js 16)

**File Location**: `src/proxy.ts`

**Function Signature**:
```typescript
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  // Proxy logic here
  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\..*|_next).*)',
  ],
};
```

**Migration Command**:
```bash
# Automatic migration (recommended)
npx @next/codemod@canary middleware-to-proxy

# Manual migration
# 1. Rename middleware.ts → proxy.ts
# 2. Rename function middleware() → proxy()
```

**Why the Change**:
- "Middleware" term confused with Express.js middleware
- "Proxy" better describes network boundary behavior
- Aligns with Edge Runtime execution model
- Next.js moving away from middleware pattern

**References**:
- Next.js docs: https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- Migration guide: https://nextjs.org/docs/messages/middleware-to-proxy

### Environment Variables

Create `.env.local` for local development:

```bash
# Backend API URL
NEXT_PUBLIC_API_URL=http://localhost:3002/api/v1

# Optional: Analytics, feature flags, etc.
```

## i18n Implementation

### Architecture

**Locale Routing**:
- Default locale: `en` (English)
- Supported locales: `en` (English), `nl` (Dutch), `fr` (French)
- URL pattern: `/{locale}/*` (e.g., `/en/listings`, `/nl/listings`, `/fr/listings`)

**Proxy** (`src/proxy.ts`):
- Automatically detects and redirects to locale-prefixed routes
- Validates locale and redirects invalid locales to default
- Adds `x-locale` header for components

**Usage in Components**:

```typescript
// Server Components
import { getTranslations } from '@/lib/i18n';

export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const t = await getTranslations(lang);

  return <h1>{t('common.welcome')}</h1>;
}

// Client Components
'use client';
import { useTranslation } from '@/lib/i18n';

export function Welcome() {
  const { t } = useTranslation();
  return <h1>{t('common.welcome')}</h1>;
}
```

**Translation Files**:
- `src/lib/i18n/en.json` - English translations
- `src/lib/i18n/nl.json` - Dutch translations
- `src/lib/i18n/fr.json` - French translations

**Format**:
```json
{
  "common": {
    "welcome": "Welcome to DakDak",
    "loading": "Loading..."
  },
  "listings": {
    "title": "Listings",
    "price": "Price"
  }
}
```

**Utilities**:
- `formatNumber(num, locale)` - Localized number formatting
- `formatCurrency(amount, locale, currency)` - Currency formatting

## API Client

### Architecture

**Location**: `src/lib/api.ts`

**Features**:
- Singleton API client instance
- Automatic JWT token management
- Token storage in localStorage
- 401 automatic redirect to login
- Type-safe API endpoints
- Error handling

**Configuration**:
```typescript
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002/api/v1';
```

### Authentication Flow

**Login**:
```typescript
import { authApi, api } from '@/lib/api';

// Login and store token
const { accessToken } = await authApi.login(email, password);
api.setToken(accessToken); // Stored automatically
```

**Token Management**:
```typescript
// Set token manually
api.setToken('your-jwt-token');

// Get current token
const token = api.getToken();

// Clear token (logout)
api.clearToken();
```

**Auto-Redirect on 401**:
- API client automatically redirects to `/auth/login` on 401 errors
- Exception: `/listings` and `/jobs` endpoints (no redirect)

### Available API Endpoints

**Auth** (`authApi`):
- `login(email, password)` - User login
- `register(data)` - User registration
- `refresh(refreshToken)` - Refresh access token
- `logout()` - User logout
- `me()` - Get current user

**Listings** (`listingsApi`):
- `getAll(params?)` - List listings (pagination, search)
- `getById(id)` - Get listing by ID
- `search(query)` - Search listings
- `nearby(lat, lng, radius)` - Geospatial search

**Videos** (`videosApi`):
- `create(data)` - Request video generation
- `getAll(params?)` - List videos
- `getById(id)` - Get video details
- `getStatus(id)` - Check processing status
- `delete(id)` - Delete video

**Jobs** (`jobsApi`):
- `preview(url)` - Preview job from URL
- `approve(jobId, options?)` - Approve and start job (supports avatar config)
- `cancel(jobId)` - Cancel job
- `getById(id)` - Get job details

**Higgsfield** (`higgsfieldApi`):
- `getAvatars()` - Get list of available avatars
- `generateAvatar(data)` - Generate avatar video from script
- `uploadCustomAvatar(data)` - Upload custom avatar image

**Social** (`socialApi`):
- `getPosts(params?)` - List posts
- `createPost(data)` - Create post
- `updatePost(id, data)` - Update post
- `deletePost(id)` - Delete post
- `publishPost(id, scheduledAt?)` - Publish/schedule post
- `getAnalytics()` - Get analytics

**Users** (`usersApi`):
- `getMe()` - Get current user
- `updateMe(data)` - Update profile
- `getFavorites(params?)` - Get favorites
- `addFavorite(listingId)` - Add to favorites
- `removeFavorite(id)` - Remove favorite

**Notifications** (`notificationsApi`):
- `getAll(params?)` - List notifications
- `markAsRead(id)` - Mark notification as read
- `markAllAsRead()` - Mark all as read
- `getUnreadCount()` - Get unread count

### Usage Examples

**Fetching Data**:
```typescript
import { listingsApi } from '@/lib/api';

// Server Component
export default async function ListingsPage() {
  const listings = await listingsApi.getAll({ page: 1, limit: 10 });
  return <div>{/* render listings */}</div>;
}

// Client Component
'use client';
import { useEffect, useState } from 'react';
import { listingsApi } from '@/lib/api';

export function ListingsList() {
  const [listings, setListings] = useState([]);

  useEffect(() => {
    listingsApi.getAll({ page: 1, limit: 10 })
      .then(data => setListings(data));
  }, []);

  return <div>{/* render listings */}</div>;
}
```

**Error Handling**:
```typescript
import { authApi } from '@/lib/api';

try {
  await authApi.login(email, password);
  // Redirect on success
} catch (error) {
  // Handle error
  console.error('Login failed:', error);
}
```

## Routing Structure

### App Router Structure

```
app/
├── [lang]/                  # Localized routes
│   ├── layout.tsx          # Language-specific layout
│   ├── page.tsx            # Home page
│   ├── auth/
│   │   ├── login/
│   │   │   └── page.tsx    # /en/auth/login
│   │   └── register/
│   │       └── page.tsx    # /en/auth/register
│   ├── listings/
│   │   ├── page.tsx        # /en/listings
│   │   └── [id]/
│   │       └── page.tsx    # /en/listings/:id
│   ├── videos/
│   │   ├── page.tsx        # /en/videos
│   │   └── [id]/
│   │       └── page.tsx    # /en/videos/:id
│   ├── jobs/
│   │   ├── page.tsx        # /en/jobs
│   │   ├── preview/
│   │   │   └── page.tsx    # /en/jobs/preview
│   │   └── [id]/
│   │       └── page.tsx    # /en/jobs/:id
│   └── social/
│       ├── page.tsx        # /en/social
│       └── posts/
│           └── [id]/
│               └── page.tsx # /en/social/posts/:id
└── layout.tsx              # Root layout
```

### Language Layout

**Location**: `app/[lang]/layout.tsx`

**Features**:
- Locale-specific metadata
- Navbar component
- Main content wrapper

**Usage**:
```typescript
export default async function LangLayout({ children, params }: LangLayoutProps) {
  const { lang } = await params;
  const locale = lang as Locale;

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="pt-16">{children}</main>
    </div>
  );
}
```

## Styling

### Tailwind CSS 4

**Configuration**: `tailwind.config.ts` (if using custom config)

**Usage**:
```typescript
export function Button() {
  return (
    <button className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600">
      Click me
    </button>
  );
}
```

**Global Styles**: `app/globals.css`

### Next Themes (Dark Mode)

**Integration**: `next-themes` package

**Usage**:
```typescript
'use client';
import { useTheme } from 'next-themes';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  return (
    <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
      Toggle theme
    </button>
  );
}
```

## State Management

### Zustand

**Location**: Create stores in `src/lib/store/` (as needed)

**Example**:
```typescript
import { create } from 'zustand';

interface AuthStore {
  user: User | null;
  login: (user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  login: (user) => set({ user }),
  logout: () => set({ user: null }),
}));
```

## Testing

### Unit Tests (Vitest)

```bash
npm run test          # Run all tests
npm run test:ui       # Vitest UI
```

**Configuration**: `vitest.config.mjs`

**Environment**: `happy-dom` for React component testing

**Example**:
```typescript
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Button from './Button';

describe('Button', () => {
  it('renders button text', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByText('Click me')).toBeInTheDocument();
  });
});
```

### E2E Tests (Playwright)

```bash
npm run test:e2e       # Run E2E tests
npm run test:e2e:ui    # Playwright UI
```

**Configuration**: `playwright.config.ts`

**Example**:
```typescript
import { test, expect } from '@playwright/test';

test('homepage loads', async ({ page }) => {
  await page.goto('http://localhost:3001/en');
  await expect(page).toHaveTitle(/DakDak/);
});
```

## Deployment

### Production Build

```bash
npm run build
npm run start
```

**Output**: `.next/` directory (or standalone for containers)

### Environment Variables

Set in production environment:
- `NEXT_PUBLIC_API_URL` - Backend API URL

### Performance Optimization

**Next.js 16 Features**:
- Static generation where possible
- Dynamic imports for code splitting
- Image optimization with `next/image`
- Font optimization with `next/font`

## Avatar Feature

### Job Approval with Avatar

**Location**: `src/app/[lang]/jobs/[id]/page.tsx`

**Features**:
- Avatar narrator toggle (enable/disable)
- Avatar selection from available presets
- Position selection (left/right bottom)
- Scale control (0.5-1.0)
- Avatar preview (when available)

**Configuration Options**:
```typescript
{
  avatar: {
    enabled: boolean;
    avatarId?: string;
    position: 'left' | 'right';
    scale: number; // 0.5-1.0
  }
}
```

**API Integration**:
- `higgsfieldApi.getAvatars()` - Load available avatars
- Avatar config passed to `jobsApi.approve()` when enabled
- Avatar videos are automatically composited during video generation

**UI Components**:
- Checkbox toggle for enabling avatar
- Dropdown for avatar selection
- Radio buttons for position (left/right)
- Range slider for scale adjustment

## Common Patterns

### Server Component with Data Fetching

```typescript
import { listingsApi } from '@/lib/api';
import { getTranslations } from '@/lib/i18n';

export default async function ListingsPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const [listings, t] = await Promise.all([
    listingsApi.getAll({ page: 1, limit: 10 }),
    getTranslations(lang),
  ]);

  return (
    <div>
      <h1>{t('listings.title')}</h1>
      {/* render listings */}
    </div>
  );
}
```

### Client Component with Interactivity

```typescript
'use client';

import { useState } from 'react';
import { useTranslation } from '@/lib/i18n';

export function SearchForm() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('common.search')}
      />
    </form>
  );
}
```

### Authentication Check

```typescript
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export function ProtectedRoute() {
  const router = useRouter();

  useEffect(() => {
    const token = api.getToken();
    if (!token) {
      router.push('/en/auth/login');
    }
  }, [router]);

  return <div>Protected content</div>;
}
```

## Troubleshooting

### Port Conflicts

Default: 3001
- Check for conflicts: `lsof -i :3001`
- Change via: `npm run dev -- -p 3000`

### API Connection Issues

```bash
# Check NEXT_PUBLIC_API_URL
echo $NEXT_PUBLIC_API_URL

# Test backend
curl http://localhost:3002/api/health
```

### Build Errors

```bash
# Clean build
rm -rf .next
npm run build

# Type checking
npm run typecheck
```

### i18n Issues

**Missing translations**:
- Fallback to English (default locale)
- Check translation files in `src/lib/i18n/`

**Locale not redirecting**:
- Check `proxy.ts` is configured
- Verify locale in URL (`/en/*`, `/nl/*`)

## Additional Resources

- Root documentation: `/Users/halil/code/habil/dakdak/CLAUDE.md`
- Backend documentation: `/Users/halil/code/habil/dakdak/apps/backend/CLAUDE.md`
- Next.js 16 docs: https://nextjs.org/docs
- React 19 docs: https://react.dev
- Tailwind CSS 4 docs: https://tailwindcss.com/docs
