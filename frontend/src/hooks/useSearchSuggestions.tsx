import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export interface ProductSuggestion {
  name: string;
  slug: string;
  min_price: number;
  image: string | null;
}

export interface CategorySuggestion {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  is_active: boolean;
}

export interface VendorSuggestion {
  name: string;
  slug: string;
  logo: string | null;
}

interface SuggestResponse {
  products: ProductSuggestion[];
  categories: CategorySuggestion[];
  vendors: VendorSuggestion[];
}

// Mirrors the backend's own 2-character gate (ProductViewSet.suggest) so a
// 0/1-character query never fires a request in the first place.
const MIN_QUERY_LENGTH = 2;

export function useSearchSuggestions(query: string) {
  const trimmed = query.trim();
  const shouldFetch = trimmed.length >= MIN_QUERY_LENGTH;

  const { data, isLoading } = useSWR<SuggestResponse>(
    shouldFetch ? ['search-suggest', trimmed] : null,
    () => apiClient.get<SuggestResponse>(`/products/suggest/?q=${encodeURIComponent(trimmed)}`),
    { revalidateOnFocus: false, shouldRetryOnError: false, dedupingInterval: 200 }
  );

  return {
    products: data?.products ?? [],
    categories: data?.categories ?? [],
    vendors: data?.vendors ?? [],
    isLoading: shouldFetch ? isLoading : false,
    hasQuery: shouldFetch,
  };
}
