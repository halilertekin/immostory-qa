# i18n Usage Examples

This document demonstrates how to use the `useTranslation` hook in your Next.js 16 app.

## Server Components (Recommended)

Server components should use the `getTranslations` function:

```tsx
import { getTranslations } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n';

interface HomePageProps {
  params: Promise<{ lang: Locale }>;
}

export default async function HomePage({ params }: HomePageProps) {
  const { lang } = await params;
  const { t } = await getTranslations(lang);

  return (
    <div>
      <h1>{t('home.heroTitle')}</h1>
      <p>{t('home.heroSubtitle')}</p>
      <button>{t('home.cta.primary')}</button>
    </div>
  );
}
```

## Client Components

Client components should use the `useTranslation` hook:

```tsx
'use client';

import { useTranslation } from '@/lib/i18n';

export function MyClientComponent() {
  const { t, locale } = useTranslation();

  return (
    <div>
      <p>Current locale: {locale}</p>
      <h1>{t('home.heroTitle')}</h1>
      <p>{t('home.heroSubtitle')}</p>
    </div>
  );
}
```

## Translation with Parameters

You can pass parameters to your translations using the `{{variable}}` syntax:

```json
{
  "listings": {
    "bedrooms": "{{count}} bedrooms",
    "price": "{{price}} EUR"
  }
}
```

Usage:

```tsx
const { t } = useTranslation();

const beds = t('listings.bedrooms', { count: 3 });
// Output: "3 bedrooms"

const price = t('listings.price', { price: 250000 });
// Output: "250000 EUR"
```

## Nested Translation Keys

Translation keys support dot notation for nested objects:

```json
{
  "home": {
    "cta": {
      "primary": "Try Free Demo",
      "secondary": "Learn More"
    }
  }
}
```

Usage:

```tsx
const primaryCta = t('home.cta.primary');
const secondaryCta = t('home.cta.secondary');
```

## Working with LanguageContext

The `useTranslation` hook automatically integrates with your existing `LanguageContext`:

```tsx
'use client';

import { useLanguage } from '@/contexts/LanguageContext';
import { useTranslation } from '@/lib/i18n';

export function LanguageAwareComponent() {
  const { locale, setLocale } = useLanguage();
  const { t } = useTranslation();

  const switchToDutch = () => {
    setLocale('nl');
  };

  return (
    <div>
      <button onClick={switchToDutch}>Switch to Dutch</button>
      <p>{t('common.language')}: {locale}</p>
    </div>
  );
}
```

## Type Safety

The translation function is fully typed:

```tsx
const { t } = useTranslation();

// TypeScript will autocomplete known keys
const title = t('home.heroTitle'); // ✅ Type-safe

// Missing keys will return the key itself and log a warning
const missing = t('nonexistent.key'); // Returns "nonexistent.key"
```

## Best Practices

1. **Use Server Components when possible**: They have better performance and don't require client-side JavaScript
2. **Keep translations organized**: Use nested objects to group related translations
3. **Handle missing translations**: The hook returns the key itself if a translation is missing
4. **Use parameters for dynamic content**: Avoid string concatenation, use interpolation instead
5. **Test both locales**: Make sure to test your app with both `en` and `nl` locales

## Adding New Translations

1. Add the key to both `/Users/halil/code/habil/dakdak/apps/web/src/lib/i18n/en.json` and `/Users/halil/code/habil/dakdak/apps/web/src/lib/i18n/nl.json`
2. Use the key in your component with `t('your.namespace.key')`
3. The translation will be available immediately in server components
4. Client components will need to reload to pick up the new translation
