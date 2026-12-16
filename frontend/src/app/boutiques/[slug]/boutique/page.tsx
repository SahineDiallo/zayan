// app/boutiques/[slug]/boutique/page.tsx
//
// Page Boutique du site d'une boutique : tout son catalogue, avec filtres et
// pagination. La première page est rendue par le serveur (indexée). Les
// catégories peuvent être choisies dans l'adresse
// (/boutique?categories=soins-visage), comme dans le catalogue de la
// marketplace : c'est là que mènent les catégories de l'accueil.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import VendorProductCatalog from '@/src/components/boutique/VendorProductCatalog';
import type { ProductsResponse } from '@/src/hooks/useFilteredProducts';
import { getProducts } from '@/src/lib/api';
import { loadShop, shopPageMetadata } from '@/src/lib/shopSite';

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  // Une seule adresse de référence, sans les filtres : /boutique.
  return shopPageMetadata(slug, {
    path: '/boutique',
    title: 'Tous les produits',
    description: (vendor) => `Tous les produits de ${vendor.name}, à commander en ligne.`,
  });
}

/** Slugs de catégories demandés dans l'adresse (?categories=a,b) ; le reste est ignoré. */
function requestedCategories(value: string | string[] | undefined): string[] {
  const raw = Array.isArray(value) ? value.join(',') : (value ?? '');
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[\w-]+$/.test(s))
    .slice(0, 10);
}

export default async function ShopCatalogPage({ params, searchParams }: PageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const vendor = await loadShop(slug);
  if (!vendor) notFound();

  const categories = requestedCategories(query.categories);
  // Texte cherché depuis le menu (?q=…, voir shopSearchPath).
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  // Même requête que le premier affichage du catalogue dans le navigateur
  // (useProducts : 24 produits par page).
  const initialProducts = (await getProducts(undefined, {
    page: 1,
    page_size: 24,
    vendor: vendor.slug,
    categories,
    ...(search ? { search } : {}),
  }).catch(() => null)) as ProductsResponse | null;

  // `key` : une autre catégorie dans l'adresse (lien de l'accueil, retour
  // arrière) repart de ses filtres, au lieu de garder ceux de la page d'avant.
  return (
    <VendorProductCatalog
      key={`${categories.join(',')}|${search}`}
      vendorSlug={vendor.slug}
      initialCategories={categories}
      initialProducts={initialProducts}
      initialSearch={search}
      focusSearch={query.recherche === '1'}
    />
  );
}
