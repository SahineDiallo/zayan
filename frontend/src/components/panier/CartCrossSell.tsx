'use client';

import ShopProductCard from '@/src/components/shop/ShopProductCard';
import { useProducts } from '@/src/hooks/useFilteredProducts';
import { useShopSite } from '@/src/components/boutique/ShopSiteContext';
import type { Product } from '@/src/lib/api';

interface CartCrossSellProps {
  excludePkIds: string[];
}

const SKELETON_COUNT = 5;

// Cart items don't carry category info (CartItem is a lightweight slice of a
// product, not the full record), so unlike SimilarProducts.tsx (which has a
// single product's category to key off) this pulls generally featured
// products rather than fetching each cart item's product just to find one
// category to filter by.
const CartCrossSell = ({ excludePkIds }: CartCrossSellProps) => {
  // Dans le site d'une boutique, seulement ses produits.
  const shopSlug = useShopSite()?.slug;
  const { products, isLoading } = useProducts('', {
    search: '',
    page: 1,
    categories: [],
    subcategories: [],
    minPrice: 0,
    maxPrice: 0,
    sortBy: 'featured',
    vendor: shopSlug,
  });

  const recommended = products.filter((p: Product) => !excludePkIds.includes(p.pkId)).slice(0, 10);

  if (!isLoading && recommended.length === 0) return null;

  return (
    <section className="mt-12">
      <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Vous pourriez aussi aimer</h2>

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
          {recommended.map((product) => (
            <ShopProductCard key={product.pkId} product={product} />
          ))}
        </div>
      )}
    </section>
  );
};

export default CartCrossSell;
