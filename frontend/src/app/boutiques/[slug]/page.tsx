// app/boutiques/[slug]/page.tsx
//
// Accueil du site d'une boutique : le modèle de page choisi par le marchand
// (bannières, produits en vedette…), puis un aperçu de ses produits et le
// lien vers la page Boutique. Rendu par le serveur pour être indexé, avec la
// fiche « Store » (JSON-LD) de la boutique.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StorefrontView from '@/src/components/boutique/StorefrontView';
import { ShopLink } from '@/src/components/boutique/ShopSiteContext';
import ShopProductCard from '@/src/components/shop/ShopProductCard';
import type { ProductsResponse } from '@/src/hooks/useFilteredProducts';
import { getProducts } from '@/src/lib/api';
import { loadShop, shopDescription, shopPageMetadata, storeJsonLd } from '@/src/lib/shopSite';

type PageProps = { params: Promise<{ slug: string }> };

/** Produits montrés sur l'accueil ; tous sont sur la page Boutique. */
const PREVIEW_SIZE = 8;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return shopPageMetadata(slug, { path: '/', description: shopDescription });
}

export default async function ShopHomePage({ params }: PageProps) {
  const { slug } = await params;
  const vendor = await loadShop(slug);
  if (!vendor) notFound();

  // Sans produits (API momentanément en erreur), l'accueil s'affiche quand
  // même, sans cette section.
  const products = (await getProducts(undefined, { page: 1, page_size: PREVIEW_SIZE, vendor: vendor.slug }).catch(
    () => null,
  )) as ProductsResponse | null;
  const preview = products?.results ?? [];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: storeJsonLd(vendor) }} />
      <StorefrontView vendor={vendor} />

      {preview.length > 0 && (
        <section aria-labelledby="nos-produits" className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h2 id="nos-produits" className="text-2xl font-bold text-foreground md:text-3xl">
              Nos produits
            </h2>
            <ShopLink href="/boutique" className="whitespace-nowrap text-sm font-semibold text-foreground underline underline-offset-4">
              Voir tout{products && products.count > preview.length ? ` (${products.count})` : ''}
            </ShopLink>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-6 lg:grid-cols-4">
            {preview.map((product) => (
              <ShopProductCard key={product.pkId} product={product} />
            ))}
          </div>
          <div className="mt-10 text-center">
            <ShopLink
              href="/boutique"
              className="inline-block rounded-md bg-primary px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              Voir tous les produits
            </ShopLink>
          </div>
        </section>
      )}
    </>
  );
}
