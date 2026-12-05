// src/hooks/useCategories.tsx
import useSWR from 'swr';
import { getSubCategories } from '@/src/lib/api';

export interface Category {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  children?: Category[];
  parent?: Category | null;
}

interface CategoryResponse {
  parent: Category | null;
  children: Category[];
}

interface UseCategoriesReturn {
  activeCategoryDetails: Category | null;
  availableCategories: Category[];
  isLoading: boolean;
  error: Error | undefined;
}

export function useCategories(categorySlug: string | null): UseCategoriesReturn {
  const { data, error, isLoading } = useSWR<CategoryResponse>(
    ['categories', categorySlug],
    () => getSubCategories(categorySlug || undefined),
    {
      revalidateOnFocus: false,
      dedupingInterval: 5000,
    }
  );
  return {
    activeCategoryDetails: data?.parent || null,
    availableCategories: data?.children || [],
    // Catégories chargées par le serveur (SWRConfig) : rien à attendre.
    isLoading: isLoading && !data,
    error,
  };
}