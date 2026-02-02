import { create } from 'zustand';
import { listingsApi } from '@/lib/api';
import type { Listing } from '@/lib/types';

type ListingsQuery = {
  page?: number;
  limit?: number;
  q?: string;
};

type ListingsState = {
  listings: Listing[];
  loading: boolean;
  error: string;
  query: string;
  setQuery: (value: string) => void;
  fetchListings: (params?: ListingsQuery) => Promise<void>;
};

export const useListingsStore = create<ListingsState>((set) => ({
  listings: [],
  loading: false,
  error: '',
  query: '',
  setQuery: (value) => set({ query: value }),
  fetchListings: async (params) => {
    set({ loading: true, error: '' });
    try {
      const response = await listingsApi.getAll(params);
      set({
        listings: response.data || [],
        loading: false,
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to load listings',
        loading: false,
      });
    }
  },
}));
