// src/hooks/useProductDetails.tsx
import useSWR from 'swr';
import { getProductBySlug, ProductDetail } from '@/src/lib/api';

interface UseProductDetailsReturn {
  product: ProductDetail | null;
  isLoading: boolean;
  error: Error | undefined;
}

/**
 * Fiche d'un produit. `initialProduct` : la fiche déjà lue par le serveur
 * (site d'une boutique), affichée tout de suite et dans le HTML envoyé aux
 * moteurs de recherche ; elle est relue dans le navigateur (stock à jour).
 */
export function useProductDetails(slug: string, initialProduct?: ProductDetail): UseProductDetailsReturn {
  const { data, error, isLoading } = useSWR<ProductDetail>(
    slug ? `/api/products/${slug}` : null,
    () => getProductBySlug(slug),
    {
      revalidateOnFocus: false,
      dedupingInterval: 60000, // Cache for 1 minute
      fallbackData: initialProduct,
    }
  );

  // Une fiche déjà affichée le reste pendant la relecture, et même si elle
  // échoue (réseau coupé) : pas de squelette ni de « Produit introuvable ».
  return {
    product: data || null,
    isLoading: isLoading && !data,
    error: data ? undefined : error,
  };
}
