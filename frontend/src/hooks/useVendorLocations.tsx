import useSWR, { useSWRConfig } from 'swr';
import { apiClient } from '@/src/lib/apiClient';
import { useSession } from '@/src/hooks/useSession';
import type { Location } from '@/src/lib/api';

interface LocationTreeResponse {
  parent: Location | null;
  children: Location[];
}

// Lazy per-level fetch (children of a given parent, or roots if none) — same
// idiom as useCategories/category_tree_view, for the /vendeur/emplacements
// breadcrumb drill-down management page.
export function useLocationTree(vendorId: string | undefined, parentId: string | null) {
  const { isAuthenticated } = useSession();
  const { mutate: globalMutate } = useSWRConfig();
  const { data, error, isLoading, mutate } = useSWR<LocationTreeResponse>(
    isAuthenticated && vendorId ? ['locations-tree', vendorId, parentId] : null,
    () => {
      const qs = new URLSearchParams({ vendor: vendorId! });
      if (parentId) qs.set('parent', parentId);
      return apiClient.get<LocationTreeResponse>(`/locations/tree/?${qs.toString()}`);
    },
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    parent: data?.parent ?? null,
    children: data?.children ?? [],
    isLoading: isAuthenticated ? isLoading : false,
    error,
    refresh: () => {
      mutate();
      return globalMutate((key) => Array.isArray(key) && key[0] === 'locations-tree');
    },
  };
}

// Full flat list — for the variant-assignment picker's client-side indentation.
export function useVendorLocationsFlat(vendorId: string | undefined) {
  const { isAuthenticated } = useSession();
  const { data, isLoading } = useSWR<Location[]>(
    isAuthenticated && vendorId ? ['locations-flat', vendorId] : null,
    () => apiClient.get<Location[]>(`/locations/flat/?vendor=${vendorId}`),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return { locations: data ?? [], isLoading: isAuthenticated ? isLoading : false };
}
