import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { VendorStats, VendorStatsRange } from '@/src/lib/api';

async function fetchStats(range: VendorStatsRange): Promise<VendorStats> {
  const query = range === 'all' ? 'range=all' : `days=${range}`;
  return apiClient.get<VendorStats>(`/orders/stats/?${query}`);
}

export function useVendorStats(range: VendorStatsRange) {
  const { isAuthenticated } = useSession();
  const { data, error, isLoading, mutate } = useSWR<VendorStats>(
    isAuthenticated ? `vendor-stats-${range}` : null,
    () => fetchStats(range),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    stats: data ?? null,
    isLoading: isAuthenticated ? isLoading : false,
    error,
    refresh: () => mutate(),
  };
}
