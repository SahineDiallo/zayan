// src/hooks/useVendorStorefront.tsx
import useSWR from 'swr';
import { getVendorStorefront } from '@/src/lib/api';
import type { Vendor } from '@/src/hooks/useVendor';

interface UseVendorStorefrontReturn {
  vendor: Vendor | null;
  isLoading: boolean;
  error: Error | undefined;
}

export function useVendorStorefront(slug: string): UseVendorStorefrontReturn {
  const { data, error, isLoading } = useSWR<Vendor>(
    slug ? `/api/vendors/${slug}` : null,
    () => getVendorStorefront(slug),
    {
      revalidateOnFocus: false,
      dedupingInterval: 60000,
    }
  );

  return {
    vendor: data || null,
    isLoading,
    error,
  };
}
