// src/lib/marketplaceData.ts
//
// Données des pages de la marketplace chargées par le serveur, pour que la
// page envoyée aux moteurs de recherche contienne déjà les produits, les
// boutiques et les gammes. Elles sont remises aux composants comme valeurs
// de départ du cache SWR (<SWRConfig value={{ fallback }}>), sous les clés
// qu'utilisent leurs hooks : les composants restent tels quels, et le
// navigateur relit ensuite ces données comme avant.
//
// Une requête en échec (API injoignable, délai dépassé) ne casse pas la
// page : elle manque simplement au cache, et le navigateur la charge
// lui-même, comme avant.

import { cache } from 'react';
import { unstable_serialize } from 'swr';
import { API_URL, productsUrl, subCategoriesUrl } from '@/src/lib/api';
import { productQuery, type Filters, type ProductsResponse } from '@/src/lib/productQuery';
import type { PublicGamme } from '@/src/hooks/useGammes';

/** Valeurs de départ du cache SWR, par clé sérialisée. */
export type SwrFallback = Record<string, unknown>;

type SwrKey = Parameters<typeof unstable_serialize>[0];

/** Délai au-delà duquel le serveur renonce et laisse le navigateur charger. */
const TIMEOUT_MS = 8000;

/** Réponse de l'API, ou le code HTTP d'une erreur, ou null si elle n'a pas répondu. */
async function fetchJson<T>(url: string): Promise<{ data: T } | { status: number } | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return response.ok ? { data: (await response.json()) as T } : { status: response.status };
  } catch {
    return null;
  }
}

/** Une entrée du cache : la clé du hook et la réponse de l'API, si elle est arrivée. */
async function entry<T>(key: SwrKey, url: string): Promise<SwrFallback> {
  const result = await fetchJson<T>(url);
  return result && 'data' in result ? { [unstable_serialize(key)]: result.data } : {};
}

/** Réunit plusieurs entrées en un seul cache, chargées en même temps. */
export async function swrFallback(...entries: Promise<SwrFallback>[]): Promise<SwrFallback> {
  return Object.assign({}, ...(await Promise.all(entries)));
}

/** Liste de useProducts(category, filters). */
export function productsEntry(category: string | null, filters: Filters): Promise<SwrFallback> {
  const { category: apiCategory, apiFilters, key } = productQuery(category, filters);
  return entry<ProductsResponse>(key, productsUrl(apiCategory, apiFilters));
}

/** Liste des boutiques de useVendorList(page). */
export const vendorListEntry = (page = 1) => entry(['vendors-list', page], `${API_URL}/vendors/?page=${page}`);

/** Gammes publiques de usePublicGammes(). */
export const publicGammesEntry = () => entry('/gammes/public/', `${API_URL}/gammes/public/`);

/** Arbre des catégories de useCategoryTree() (cercles de l'accueil). */
export const categoryTreeEntry = () => entry('/categories/tree/', `${API_URL}/categories/tree/`);

/** Catégories du catalogue de useCategories(null) (filtres de /boutique). */
export const catalogCategoriesEntry = () => entry(['categories', null], subCategoriesUrl());

/**
 * Une gamme publique (usePublicGamme(slug)) : la gamme, « missing » si l'API
 * répond qu'elle n'existe pas (404), null si l'API n'a pas répondu. Lue une
 * seule fois par rendu (cache), pour les métadonnées comme pour la page.
 */
export const loadPublicGamme = cache(async (slug: string): Promise<PublicGamme | 'missing' | null> => {
  const result = await fetchJson<PublicGamme>(`${API_URL}/gammes/${encodeURIComponent(slug)}/public/`);
  if (!result) return null;
  if ('data' in result) return result.data;
  return result.status === 404 ? 'missing' : null;
});

/** Clé du cache de usePublicGamme(slug). */
export const publicGammeKey = (slug: string) => unstable_serialize(`/gammes/${slug}/public/`);
