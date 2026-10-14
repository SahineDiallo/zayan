// src/hooks/useVendorCategoriesTree.tsx
import useSWR from 'swr';
import { getVendorCategoriesTree, type VendorCategoryTreeNode } from '@/src/lib/api';

export function useVendorCategoriesTree(slug: string | null) {
  const { data, error, isLoading } = useSWR<{ children: VendorCategoryTreeNode[] }>(
    slug ? `/api/vendors/${slug}/categories-tree` : null,
    () => getVendorCategoriesTree(slug as string),
    { revalidateOnFocus: false, dedupingInterval: 60000 },
  );

  return { availableCategories: data?.children ?? [], isLoading, error };
}
