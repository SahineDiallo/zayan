'use client';

import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import ShopFilterPanel from '@/src/components/shop/ShopFilterPanel';
import MobileFilterDrawer from '@/src/components/shop/MobileFilterDrawer';
import ProductGrid from '@/src/components/shop/ProductGrid';
import { useVendorCategoriesTree } from '@/src/hooks/useVendorCategoriesTree';
import { useProducts, type Filters, type ProductsResponse } from '@/src/hooks/useFilteredProducts';

interface VendorProductCatalogProps {
  vendorSlug: string;
  // Première page du catalogue, chargée par le serveur avec les filtres par
  // défaut (voir app/boutiques/[slug]/page.tsx).
  initialProducts?: ProductsResponse | null;
}

const DEFAULT_FILTERS: Filters = {
  search: '',
  page: 1,
  categories: [],
  subcategories: [],
  minPrice: 0,
  maxPrice: 0,
  sortBy: 'featured',
};

// Reuses /boutique's exact filter/pagination stack (ShopFilterPanel,
// MobileFilterDrawer, ProductGrid), just scoped to one vendor's real
// catalog instead of the whole marketplace. Filter state stays local to
// this component rather than URL-synced — this is a secondary section on
// a page whose identity is already the vendor, unlike /boutique itself.
const VendorProductCatalog = ({ vendorSlug, initialProducts }: VendorProductCatalogProps) => {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { availableCategories, isLoading: isLoadingCategories } = useVendorCategoriesTree(vendorSlug);

  // Tant que le visiteur n'a touché à aucun filtre, `filters` est encore
  // DEFAULT_FILTERS lui-même : les produits chargés par le serveur valent pour
  // ces filtres-là seulement.
  const serverProducts = filters === DEFAULT_FILTERS ? initialProducts ?? undefined : undefined;
  const { products, isLoading, totalPages } = useProducts('', { ...filters, vendor: vendorSlug }, serverProducts);
  // SWR garde isLoading vrai tant que sa propre requête n'a pas abouti, même
  // avec des données de départ : sans cela, la grille afficherait son
  // squelette au lieu des produits déjà reçus du serveur.
  const showSkeleton = isLoading && !serverProducts;

  const updateFilters = (partial: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...partial, page: partial.page ?? 1 }));
  };

  return (
    <section id="produits" className="site-container px-4 py-10 md:py-14 border-t border-[#eee]">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl md:text-2xl font-bold text-foreground">Tous les produits</h2>
        <button
          type="button"
          onClick={() => setMobileFiltersOpen(true)}
          className="md:hidden flex items-center gap-1.5 text-sm font-medium border border-[#e0e0e0] rounded-[5px] px-3 py-2"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Filtres
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-8 items-start">
        <div className="hidden md:block sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto">
          <ShopFilterPanel
            filters={filters}
            onFilterChange={updateFilters}
            categories={availableCategories}
            isLoadingCategories={isLoadingCategories}
          />
        </div>

        <ProductGrid
          products={products}
          isLoading={showSkeleton}
          currentPage={filters.page}
          totalPages={totalPages}
          onPageChange={(page) => updateFilters({ page })}
        />
      </div>

      <MobileFilterDrawer
        open={mobileFiltersOpen}
        onOpenChange={setMobileFiltersOpen}
        filters={filters}
        onFilterChange={updateFilters}
        categories={availableCategories}
        isLoadingCategories={isLoadingCategories}
      />
    </section>
  );
};

export default VendorProductCatalog;
