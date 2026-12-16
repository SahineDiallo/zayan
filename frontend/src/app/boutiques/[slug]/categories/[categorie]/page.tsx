// app/boutiques/[slug]/categories/[categorie]/page.tsx
//
// Page d'une catégorie du site d'une boutique (awa.zayan-sn.com/categories/colliers) :
// son titre, son fil d'Ariane, ses sous-catégories et ses produits, ceux des
// sous-catégories compris. Seules les catégories où la boutique a un produit
// en vente ont une page (le menu « Boutique » mène ici). La première page de
// produits est rendue par le serveur (indexée).

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import VendorProductCatalog from '@/src/components/boutique/VendorProductCatalog';
import { ShopLink } from '@/src/components/boutique/ShopSiteContext';
import type { ProductsResponse } from '@/src/hooks/useFilteredProducts';
import { getProducts } from '@/src/lib/api';
import { loadShop, shopPageMetadata } from '@/src/lib/shopSite';
import { loadShopCategories } from '@/src/lib/storefront/load';
import { categoryPath, findCategory } from '@/src/lib/storefront/shopCategories';

type PageProps = { params: Promise<{ slug: string; categorie: string }> };

async function loadCategory(slug: string, categorie: string) {
  const tree = await loadShopCategories(slug);
  return tree ? findCategory(tree, decodeURIComponent(categorie)) : null;
}

const countLabel = (count: number) => `${count.toLocaleString('fr-FR')} produit${count > 1 ? 's' : ''}`;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, categorie } = await params;
  const found = await loadCategory(slug, categorie);
  if (!found) return { title: 'Catégorie introuvable', robots: { index: false } };
  const { category } = found;
  return shopPageMetadata(slug, {
    path: categoryPath(category.slug),
    title: category.name,
    description: (vendor) => `${category.name} de ${vendor.name} : ${countLabel(category.count)}, à commander en ligne.`,
  });
}

export default async function ShopCategoryPage({ params }: PageProps) {
  const { slug, categorie } = await params;
  const [vendor, found] = await Promise.all([loadShop(slug), loadCategory(slug, categorie)]);
  if (!vendor || !found) notFound();
  const { category, parent } = found;

  // Même requête que le premier affichage du catalogue dans le navigateur.
  const initialProducts = (await getProducts(category.slug, {
    page: 1,
    page_size: 24,
    vendor: vendor.slug,
  }).catch(() => null)) as ProductsResponse | null;

  const breadcrumb = (
    <nav aria-label="Fil d’Ariane" className="mb-3">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-[var(--ink-muted)]">
        <li>
          <ShopLink href="/boutique" className="hover:text-[var(--ink)] hover:underline">
            Boutique
          </ShopLink>
        </li>
        {parent && (
          <li className="flex items-center gap-1">
            <ChevronRight aria-hidden className="h-3.5 w-3.5" />
            <ShopLink href={categoryPath(parent.slug)} className="hover:text-[var(--ink)] hover:underline">
              {parent.name}
            </ShopLink>
          </li>
        )}
        <li className="flex items-center gap-1">
          <ChevronRight aria-hidden className="h-3.5 w-3.5" />
          <span aria-current="page" className="text-[var(--ink)]">
            {category.name}
          </span>
        </li>
      </ol>
    </nav>
  );

  const lead = (
    <div className="mb-6 space-y-3">
      <p className="text-sm text-[var(--ink-muted)]">{countLabel(category.count)}</p>
      {category.children.length > 0 && (
        <ul
          aria-label={`Sous-catégories de ${category.name}`}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
        >
          {category.children.map((child) => (
            <li key={child.slug} className="shrink-0">
              <ShopLink
                href={categoryPath(child.slug)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--line)] px-4 text-sm font-medium transition-colors hover:bg-[var(--surface-alt)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
              >
                {child.name}
                <span className="text-[var(--ink-muted)]">{child.count}</span>
              </ShopLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <VendorProductCatalog
      key={category.slug}
      vendorSlug={vendor.slug}
      baseCategory={category.slug}
      title={category.name}
      breadcrumb={breadcrumb}
      lead={lead}
      initialProducts={initialProducts}
    />
  );
}
