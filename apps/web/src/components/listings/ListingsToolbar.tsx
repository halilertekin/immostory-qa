'use client';

import { useTranslation } from '@/lib/i18n/client';

type ListingsToolbarProps = {
  query: string;
  onQueryChange: (value: string) => void;
  onSearch: () => void;
  onReset: () => void;
};

export default function ListingsToolbar({
  query,
  onQueryChange,
  onSearch,
  onReset,
}: ListingsToolbarProps) {
  const { t } = useTranslation('listings');

  return (
    <div className="card p-4 mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-1 gap-3">
        <div className="relative flex-1">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            className="glass-input w-full pl-10"
            placeholder={t('searchPlaceholder')}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && onSearch()}
          />
        </div>
        <button className="btn-primary whitespace-nowrap" onClick={onSearch}>
          {t('search')}
        </button>
      </div>
      <button
        className="text-sm text-[var(--text-secondary)] hover:text-[var(--foreground)] transition-colors"
        onClick={onReset}
      >
        {t('clearFilters')}
      </button>
    </div>
  );
}
