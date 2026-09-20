import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';

export interface VendorClient {
  customer_phone: string;
  customer_name: string;
  total_spent: string | number;
  order_count: number;
  last_order_at: string;
}

interface PaginatedClients {
  count: number;
  results: VendorClient[];
}

async function fetchClients(): Promise<VendorClient[]> {
  const data = await apiClient.get<PaginatedClients | VendorClient[]>('/orders/clients/');
  return Array.isArray(data) ? data : data.results;
}

export function useVendorClients() {
  const { isAuthenticated } = useSession();
  const { data, error, isLoading } = useSWR(
    isAuthenticated ? 'vendor-clients' : null,
    fetchClients,
    { revalidateOnFocus: false }
  );

  return {
    clients: data ?? [],
    isLoading,
    error,
  };
}
