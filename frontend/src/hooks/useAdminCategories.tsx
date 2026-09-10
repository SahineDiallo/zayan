'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export interface CategoryNode {
  pkId: string;
  name: string;
  slug: string;
  image: string | null;
  is_active: boolean;
  level: number;
  product_count: number;
  children: CategoryNode[];
}

const fetchTree = () => apiClient.get<CategoryNode[]>('/categories/tree/');

export function useAdminCategories() {
  const { data, error, isLoading, mutate } = useSWR<CategoryNode[]>('/categories/tree/', fetchTree, {
    revalidateOnFocus: false,
  });
  return { tree: data ?? [], error, isLoading, refresh: () => mutate() };
}

export async function createCategory(input: { name: string; parent_pkId?: string | null; image?: File | null; is_active?: boolean }) {
  const fd = new FormData();
  fd.append('name', input.name.trim());
  if (input.parent_pkId) fd.append('parent_pkId', input.parent_pkId);
  if (input.image) fd.append('image', input.image);
  fd.append('is_active', input.is_active === false ? 'false' : 'true');
  return apiClient.post('/categories/', fd);
}

export async function updateCategory(pkId: string, input: { name?: string; is_active?: boolean; image?: File | null; parent_pkId?: string | null }) {
  const fd = new FormData();
  if (input.name != null) fd.append('name', input.name.trim());
  if (input.is_active != null) fd.append('is_active', input.is_active ? 'true' : 'false');
  if (input.image) fd.append('image', input.image);
  if (input.parent_pkId !== undefined) fd.append('parent_pkId', input.parent_pkId ?? '');
  return apiClient.patch(`/categories/${pkId}/`, fd);
}

export async function deleteCategory(pkId: string) {
  return apiClient.delete(`/categories/${pkId}/`);
}
