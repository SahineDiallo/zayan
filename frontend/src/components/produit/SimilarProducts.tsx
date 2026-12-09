'use client';

import ShopProductCard from '@/src/components/shop/ShopProductCard';
import { useProducts } from '@/src/hooks/useFilteredProducts';
import { useShopSite } from '@/src/components/boutique/ShopSiteContext';
import type { Product } from '@/src/lib/api';

interface SimilarProductsProps {
  categorySlug: string;
  excludePkId: string;
}

const SKELETON_COUNT = 5;

const SimilarProducts = ({ categorySlug, excludePkId }: SimilarProductsProps) => {
  // Dans le site d'une boutique, seulement ses produits.
  const shopSlug = useShopSite()?.slug;
  const { products, isLoading } = useProducts(categorySlug, {
    search: '',
    page: 1,
    categories: [],
    subcategories: [],
    minPrice: 0,
    maxPrice: 0,
    sortBy: 'featured',
    vendor: shopSlug,
  });

  const similar = products.filter((p: Product) => p.pkId !== excludePkId).slice(0, 10);

  if (!isLoading && similar.length === 0) return null;

  return (
    <section className="py-10 md:py-14">
      <div className="site-container px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Produits similaires</h2>

        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-6">
            {[...Array(SKELETON_COUNT)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-square bg-[var(--surface-alt,#f8f8f8)] rounded-lg" />
                <div className="mt-3 space-y-2">
                  <div className="h-3 bg-[var(--surface-alt,#f8f8f8)] rounded w-1/3" />
                  <div className="h-4 bg-[var(--surface-alt,#f8f8f8)] rounded w-3/4" />
                  <div className="h-3 bg-[var(--surface-alt,#f8f8f8)] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-6">
            {similar.map((product) => (
              <ShopProductCard key={product.pkId} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default SimilarProducts;
