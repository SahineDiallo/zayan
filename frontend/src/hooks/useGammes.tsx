'use client';

import useSWR from 'swr';
import { apiClient } from '@/src/lib/apiClient';

export interface GammeProductMini {
  pkId: string;
  name: string;
  slug: string;
  image: string | null;
  min_price: number | string | null;
}

export interface VendorGamme {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  products: GammeProductMini[];
  price: string;
  promo_price: string | null;
  show_on_boutique: boolean;
  is_active: boolean;
  effective_price: number | string;
  components_total: number | string;
  available_stock: number;
  created_at: string;
  updated_at: string;
}

export interface PublicGamme {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  vendor_name: string;
  vendor_slug: string;
  products: GammeProductMini[];
  price: string;
  promo_price: string | null;
  effective_price: number | string;
  components_total: number | string;
  available_stock: number;
}

const get = <T,>(url: string) => apiClient.get<T>(url);

export function useVendorGammes() {
  const { data, error, isLoading, mutate } = useSWR<VendorGamme[]>('/gammes/mine/', get, {
    revalidateOnFocus: false,
  });
  return { gammes: data ?? [], error, isLoading, refresh: () => mutate() };
}

export function usePublicGammes() {
  const { data, error, isLoading } = useSWR<PublicGamme[]>('/gammes/public/', get, {
    revalidateOnFocus: false,
  });
  // Données chargées par le serveur (SWRConfig) : rien à attendre.
  return { gammes: data ?? [], error, isLoading: isLoading && !data };
}

export function usePublicGamme(slug: string | null) {
  const { data, error, isLoading } = useSWR<PublicGamme>(
    slug ? `/gammes/${slug}/public/` : null, get, { revalidateOnFocus: false },
  );
  return { gamme: data ?? null, error, isLoading: isLoading && !data };
}
