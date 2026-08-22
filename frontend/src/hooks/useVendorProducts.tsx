import useSWR, { useSWRConfig } from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { Product, PaginatedResponse } from '@/src/lib/api';

interface UseVendorProductsParams {
  page?: number;
  search?: string;
  ordering?: string;
  isActive?: boolean;
}

interface FetchMineResult {
  products: Product[];
  count: number;
  totalPages: number;
}

async function fetchMine(params: UseVendorProductsParams): Promise<FetchMineResult> {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.search) qs.set('search', params.search);
  if (params.ordering) qs.set('ordering', params.ordering);
  if (params.isActive !== undefined) qs.set('is_active', String(params.isActive));
  const query = qs.toString();

  const data = await apiClient.get<PaginatedResponse | Product[]>(`/products/mine/${query ? `?${query}` : ''}`);
  if (Array.isArray(data)) {
    return { products: data, count: data.length, totalPages: 1 };
  }
  return { products: data.results, count: data.count, totalPages: data.total_pages ?? 1 };
}

export function useVendorProducts(params: UseVendorProductsParams = {}) {
  const { isAuthenticated } = useSession();
  const { mutate: globalMutate } = useSWRConfig();
  const { data, error, isLoading, mutate } = useSWR(
    isAuthenticated ? ['products-mine', params.page, params.search, params.ordering, params.isActive] : null,
    () => fetchMine(params),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    products: data?.products ?? [],
    count: data?.count ?? 0,
    totalPages: data?.totalPages ?? 1,
    isLoading: isAuthenticated ? isLoading : false,
    error,
    // Revalidates every cached param combination (search/filter/page variants
    // the user has visited), not just the one currently bound to this hook
    // instance — otherwise switching back to a previously-viewed filter after
    // a mutation (delete/bulk action) would silently serve stale cached data.
    refresh: () => {
      mutate();
      return globalMutate((key) => Array.isArray(key) && key[0] === 'products-mine');
    },
  };
}
