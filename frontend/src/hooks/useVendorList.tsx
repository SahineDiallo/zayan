import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export interface VendorListItem {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  banner: string | null;
  description: string;
}

interface VendorListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: VendorListItem[];
}

// Public /vendors/ list — already scoped to approved-only vendors server-side
// (VendorViewSet.get_queryset, anonymous branch) and already serialized with
// VendorPublicSerializer, so no dedicated backend endpoint was needed here.
export function useVendorList(page: number = 1) {
  const { data, isLoading } = useSWR<VendorListResponse>(
    ['vendors-list', page],
    () => apiClient.get<VendorListResponse>(`/vendors/?page=${page}`),
    { revalidateOnFocus: false, shouldRetryOnError: false }
  );

  return {
    vendors: data?.results ?? [],
    count: data?.count ?? 0,
    hasNext: Boolean(data?.next),
    hasPrevious: Boolean(data?.previous),
    // Liste chargée par le serveur (SWRConfig) : rien à attendre.
    isLoading: isLoading && !data,
  };
}
