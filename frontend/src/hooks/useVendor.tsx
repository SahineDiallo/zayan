import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';

export type VendorStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface VendorDeliveryZone {
  id: string;
  zone_name: string;
  fee: string;
}

export interface Vendor {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  banner: string | null;
  description: string;
  phone: string;
  email: string;
  wave_number: string;
  whatsapp_number: string;
  default_delivery_fee: string;
  is_active: boolean;
  delivery_zones: VendorDeliveryZone[];
  status: VendorStatus;
  rejection_reason: string;
  commission_rate: string | null;
  created_at: string;
  updated_at: string;
}

async function fetchMine(): Promise<Vendor | null> {
  const vendors = await apiClient.get<Vendor[]>('/vendors/mine/');
  return vendors[0] ?? null;
}

export function useVendor() {
  const { isAuthenticated } = useSession();
  const { data, error, isLoading, mutate } = useSWR<Vendor | null>(
    isAuthenticated ? 'vendor-mine' : null,
    fetchMine,
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    vendor: data ?? null,
    isLoading: isAuthenticated ? isLoading : false,
    error,
    refresh: () => mutate(),
  };
}
