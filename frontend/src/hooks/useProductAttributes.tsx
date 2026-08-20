import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import type { ProductAttribute, Unit } from '@/src/lib/api';

export function useProductAttributes() {
  const { data, error, isLoading, mutate } = useSWR<ProductAttribute[]>(
    'product-attributes',
    () => apiClient.get<ProductAttribute[]>('/product-attributes/'),
    { revalidateOnFocus: false }
  );

  return {
    attributes: data ?? [],
    isLoading,
    error,
    refresh: () => mutate(),
  };
}

export function useUnits() {
  const { data, error, isLoading } = useSWR<Unit[]>(
    'units',
    () => apiClient.get<Unit[]>('/units/'),
    { revalidateOnFocus: false }
  );

  return {
    units: data ?? [],
    isLoading,
    error,
  };
}
