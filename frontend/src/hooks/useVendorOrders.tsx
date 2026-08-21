import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { VendorOrder } from '@/src/lib/api';

interface PaginatedOrders {
  count: number;
  next: string | null;
  previous: string | null;
  results: VendorOrder[];
}

async function fetchMine(): Promise<VendorOrder[]> {
  const data = await apiClient.get<PaginatedOrders | VendorOrder[]>('/orders/mine/');
  return Array.isArray(data) ? data : data.results;
}

// No push/WebSocket infra exists yet, so new-order awareness is polling-based.
const POLL_INTERVAL_MS = 45_000;

export function useVendorOrders() {
  const { isAuthenticated } = useSession();
  const { data, error, isLoading, mutate } = useSWR<VendorOrder[]>(
    isAuthenticated ? 'orders-mine' : null,
    fetchMine,
    { revalidateOnFocus: false, shouldRetryOnError: false, refreshInterval: POLL_INTERVAL_MS }
  );

  return {
    orders: data ?? [],
    isLoading: isAuthenticated ? isLoading : false,
    error,
    refresh: () => mutate(),
  };
}
