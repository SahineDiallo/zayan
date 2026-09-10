import useSWR, { useSWRConfig } from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { InventoryResponse } from '@/src/lib/api';

interface UseVendorInventoryParams {
  page?: number;
  search?: string;
  stockStatus?: 'all' | 'low' | 'out';
  ordering?: string;
  startDate?: string;
  endDate?: string;
  category?: string;
}

async function fetchInventory(params: UseVendorInventoryParams): Promise<InventoryResponse> {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.search) qs.set('search', params.search);
  if (params.stockStatus) qs.set('stock_status', params.stockStatus);
  if (params.ordering) qs.set('ordering', params.ordering);
  if (params.startDate) qs.set('start_date', params.startDate);
  if (params.endDate) qs.set('end_date', params.endDate);
  if (params.category) qs.set('category', params.category);
  const query = qs.toString();

  return apiClient.get<InventoryResponse>(`/products/inventory/${query ? `?${query}` : ''}`);
}

export function useVendorInventory(params: UseVendorInventoryParams = {}) {
  const { isAuthenticated } = useSession();
  const { mutate: globalMutate } = useSWRConfig();
  const { data, error, isLoading, mutate } = useSWR(
    isAuthenticated
      ? [
          'inventory', params.page, params.search, params.stockStatus, params.ordering,
          params.startDate, params.endDate, params.category,
        ]
      : null,
    () => fetchInventory(params),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    rows: data?.results ?? [],
    summary: data?.summary ?? null,
    count: data?.count ?? 0,
    totalPages: data?.total_pages ?? 1,
    isLoading: isAuthenticated ? isLoading : false,
    error,
    refresh: () => {
      mutate();
      return globalMutate((key) => Array.isArray(key) && key[0] === 'inventory');
    },
  };
}
