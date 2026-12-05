'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export interface CategoryTreeNode {
  pkId: string;
  name: string;
  slug: string;
  image: string | null;
  is_active: boolean;
  level: number;
  product_count: number;
  children: CategoryTreeNode[];
}

const fetchTree = () => apiClient.get<CategoryTreeNode[]>('/categories/tree/');

export function useCategoryTree() {
  const { data, error, isLoading } = useSWR<CategoryTreeNode[]>('/categories/tree/', fetchTree, {
    revalidateOnFocus: false,
  });
  // Arbre chargé par le serveur (SWRConfig) : rien à attendre.
  return { categories: data ?? [], error, isLoading: isLoading && !data };
}
