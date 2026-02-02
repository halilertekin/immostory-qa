'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Listing } from '@/lib/types';

type ListingCardProps = {
  listing: Listing;
};

const formatPrice = (price?: number | string | null, priceType?: string) => {
  if (price === null || price === undefined || price === '') return 'Price N/A';
  const numeric = typeof price === 'string' ? Number(price) : price;
  if (!Number.isFinite(numeric)) return 'Price N/A';
  const formatted = new Intl.NumberFormat('nl-BE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(numeric);
  if (!priceType) return formatted;
  return `${formatted} ${priceType === 'rent' ? '/ month' : ''}`.trim();
};

export default function ListingCard({ listing }: ListingCardProps) {
  const pathname = usePathname();
  const locale = pathname.split('/')[1] || 'en';
  const coverImage = listing.images?.[0]?.url;
  const priceLabel = formatPrice(listing.price ?? null, listing.priceType);

  return (
    <Link
      href={`/${locale}/listings/${listing.id}`}
      className="card block overflow-hidden group"
    >
      <div className="aspect-[4/3] w-full bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-900 relative overflow-hidden">
        {coverImage ? (
          <img
            src={coverImage}
            alt={listing.title}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center">
            <svg className="w-12 h-12 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          </div>
        )}
      </div>
      <div className="p-4">
        <h3 className="text-lg font-semibold text-[var(--foreground)] line-clamp-1">{listing.title}</h3>
        <p className="text-sm text-[var(--text-secondary)] mt-1">{listing.city || 'Location N/A'}</p>
        <p className="mt-2 text-purple-600 dark:text-purple-400 font-bold text-lg">{priceLabel}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {listing.propertyType && (
            <span className="badge bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)]">
              {listing.propertyType}
            </span>
          )}
          {listing.bedrooms ? (
            <span className="badge bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border)]">
              {listing.bedrooms} beds
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
