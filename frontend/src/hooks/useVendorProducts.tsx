import useSWR, { useSWRConfig } from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { Product, PaginatedResponse, Category } from '@/src/lib/api';

interface UseVendorProductsParams {
  page?: number;
  search?: string;
  ordering?: string;
  isActive?: boolean;
  isArchived?: boolean;
  category?: string;
  startDate?: string;
  endDate?: string;
  stockStatus?: 'low' | 'out' | 'in_stock';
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
  if (params.isArchived !== undefined) qs.set('is_archived', String(params.isArchived));
  if (params.category) qs.set('category', params.category);
  if (params.startDate) qs.set('start_date', params.startDate);
  if (params.endDate) qs.set('end_date', params.endDate);
  if (params.stockStatus) qs.set('stock_status', params.stockStatus);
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
    isAuthenticated
      ? [
          'products-mine', params.page, params.search, params.ordering, params.isActive, params.isArchived,
          params.category, params.startDate, params.endDate, params.stockStatus,
        ]
      : null,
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

// Distinct categories among the requester's own products — only ever
// categories that actually have at least one product, so a filter tab is
// never empty. Powers the POS category tabs.
export function useVendorProductCategories(isActive?: boolean) {
  const { isAuthenticated } = useSession();
  const { data, isLoading } = useSWR<Category[]>(
    isAuthenticated ? ['products-categories-mine', isActive] : null,
    () => {
      const qs = isActive !== undefined ? `?is_active=${isActive}` : '';
      return apiClient.get<Category[]>(`/products/categories_mine/${qs}`);
    },
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return { categories: data ?? [], isLoading: isAuthenticated ? isLoading : false };
}
