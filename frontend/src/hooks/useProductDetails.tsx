// src/hooks/useProductDetails.tsx
import useSWR from 'swr';
import { getProductBySlug, ProductDetail } from '@/src/lib/api';

interface UseProductDetailsReturn {
  product: ProductDetail | null;
  isLoading: boolean;
  error: Error | undefined;
}

export function useProductDetails(slug: string): UseProductDetailsReturn {
  const { data, error, isLoading } = useSWR<ProductDetail>(
    slug ? `/api/products/${slug}` : null,
    () => getProductBySlug(slug),
    {
      revalidateOnFocus: false,
      dedupingInterval: 60000, // Cache for 1 minute
    }
  );

  return {
    product: data || null,
    isLoading,
    error,
  };
}