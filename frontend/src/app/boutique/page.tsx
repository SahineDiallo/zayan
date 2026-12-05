// app/boutique/page.tsx : le catalogue de la marketplace (CatalogueView),
// préparé par le serveur avec les produits des filtres de l'adresse
// (?categories=…, ?page=…), pour les moteurs de recherche.

import type { Metadata } from 'next';
import { SWRConfig } from 'swr';
import { catalogCategoriesEntry, productsEntry, swrFallback } from '@/src/lib/marketplaceData';
import { catalogFilters } from '@/src/lib/productQuery';
import { mainSiteUrl, MAIN_SITE_URL } from '@/src/lib/shopUrl';
import CatalogueView from './CatalogueView';

type SearchParams = Record<string, string | string[] | undefined>;
type PageProps = { searchParams: Promise<SearchParams> };

/** Paramètres de l'adresse, lus comme URLSearchParams.get dans le navigateur (première valeur). */
function toUrlParams(record: SearchParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(record)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(name, first);
  }
  return params;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const filters = catalogFilters(toUrlParams(await searchParams));
  // Adresse de référence : le catalogue, ses catégories et sa page. Le tri,
  // les prix et les promotions n'en font pas une autre page.
  const reference = new URLSearchParams();
  if (filters.categories.length > 0) reference.set('categories', filters.categories.join(','));
  if (filters.page > 1) reference.set('page', String(filters.page));
  const query = reference.toString();
  return {
    title: 'Boutique | Zayan',
    description: 'Tous les produits de cosmétique des boutiques de Dakar et du Sénégal réunies sur Zayan.',
    alternates: MAIN_SITE_URL ? { canonical: mainSiteUrl(`/boutique${query ? `?${query}` : ''}`) } : undefined,
    // Résultats d'une recherche : une page par mot cherché, pas à indexer
    // (leurs liens vers les produits, si).
    robots: filters.search ? { index: false, follow: true } : undefined,
  };
}

export default async function CataloguePage({ searchParams }: PageProps) {
  // Mêmes filtres que ceux que CatalogueView lit dans l'adresse (catalogFilters).
  const filters = catalogFilters(toUrlParams(await searchParams));
  const fallback = await swrFallback(productsEntry('', filters), catalogCategoriesEntry());
  return (
    <SWRConfig value={{ fallback }}>
      <CatalogueView />
    </SWRConfig>
  );
}
