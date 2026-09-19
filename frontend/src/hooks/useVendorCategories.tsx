// src/hooks/useVendorCategories.tsx
import useSWR from 'swr';
import { getVendorCategories, type VendorCategoryTile } from '@/src/lib/api';

export function useVendorCategories(slug: string | null) {
  const { data, error, isLoading } = useSWR<VendorCategoryTile[]>(
    slug ? `/api/vendors/${slug}/categories` : null,
    () => getVendorCategories(slug as string),
    { revalidateOnFocus: false, dedupingInterval: 60000 },
  );

  return { categories: data ?? [], isLoading, error };
}
