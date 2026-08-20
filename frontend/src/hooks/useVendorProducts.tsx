import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { Product, PaginatedResponse } from '@/src/lib/api';

async function fetchMine(): Promise<Product[]> {
  const data = await apiClient.get<PaginatedResponse | Product[]>('/products/mine/');
  return Array.isArray(data) ? data : data.results;
}

export function useVendorProducts() {
  const { isAuthenticated } = useSession();
  const { data, error, isLoading, mutate } = useSWR<Product[]>(
    isAuthenticated ? 'products-mine' : null,
    fetchMine,
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    products: data ?? [],
    isLoading: isAuthenticated ? isLoading : false,
    error,
    refresh: () => mutate(),
  };
}
