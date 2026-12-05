// src/hooks/useFilteredProducts.tsx

import useSWR, { unstable_serialize, useSWRConfig } from 'swr';
import { getProducts, type Product } from '@/src/lib/api';
import { productQuery, type Filters, type ProductsResponse } from '@/src/lib/productQuery';

export type { Filters, ProductsResponse };

interface UseProductsReturn {
  products: Product[];
  totalPages: number;
  totalCount: number;
  isLoading: boolean;
  error: Error | undefined;
}

export function useProducts(
  category?: string | null,  // ✅ Optional category
  filters?: Filters,
  // Données déjà chargées par le serveur (vitrine d'une boutique), affichées
  // dès le premier rendu, donc présentes dans la page envoyée aux moteurs.
  // Ne les passer que pour les filtres avec lesquels elles ont été chargées.
  // Les pages de la marketplace passent plutôt par SWRConfig (lib/marketplaceData.ts).
  fallbackData?: ProductsResponse
): UseProductsReturn {
  // Filtres de l'API et clé du cache : lib/productQuery.ts, partagé avec le serveur.
  const { category: apiCategory, apiFilters, key: cacheKey } = productQuery(category, filters);
  // Données de départ pour ces filtres : fallbackData, ou cache rempli par le
  // serveur (SWRConfig). SWR signale quand même isLoading tant qu'il ne les a
  // pas relues ; les afficher tout de suite garde le rendu du serveur.
  const { fallback } = useSWRConfig();
  const hasStartingData = fallbackData !== undefined || unstable_serialize(cacheKey) in fallback;

  const { data, error, isLoading } = useSWR<ProductsResponse>(
    cacheKey,
    () => getProducts(apiCategory, apiFilters),
    {
      keepPreviousData: true,
      revalidateOnFocus: false,
      dedupingInterval: 2000,
      fallbackData,
    }
  );

  return {
    products: data?.results || [],
    totalPages: data?.total_pages || 1,
    totalCount: data?.count || 0,
    // Avec des données de départ, rien à attendre. Sans elles, un changement
    // de filtres attend toujours la nouvelle liste (keepPreviousData garde
    // l'ancienne dans data).
    isLoading: isLoading && !hasStartingData,
    error,
  };
}
