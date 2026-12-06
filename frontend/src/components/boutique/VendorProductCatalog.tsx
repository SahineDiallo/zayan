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
  // Catégories choisies dans l'adresse de la page (?categories=…).
  initialCategories?: string[];
  // Première page du catalogue, chargée par le serveur avec les filtres de
  // départ (voir app/boutiques/[slug]/boutique/page.tsx).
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

// Page Boutique du site d'une boutique : reprend les filtres et la
// pagination du catalogue de la marketplace (ShopFilterPanel,
// MobileFilterDrawer, ProductGrid), limités aux produits de la boutique. Les
// filtres partent de l'adresse (catégories) puis restent propres à la page,
// sans modifier l'adresse.
const VendorProductCatalog = ({ vendorSlug, initialCategories = [], initialProducts }: VendorProductCatalogProps) => {
  const [initialFilters] = useState<Filters>(() =>
    initialCategories.length ? { ...DEFAULT_FILTERS, categories: initialCategories } : DEFAULT_FILTERS,
  );
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { availableCategories, isLoading: isLoadingCategories } = useVendorCategoriesTree(vendorSlug);

  // Tant que le visiteur n'a touché à aucun filtre, `filters` est encore
  // l'objet de départ lui-même : les produits chargés par le serveur valent
  // pour ces filtres-là seulement.
  const serverProducts = filters === initialFilters ? initialProducts ?? undefined : undefined;
  const { products, isLoading, totalPages } = useProducts('', { ...filters, vendor: vendorSlug }, serverProducts);
  // SWR garde isLoading vrai tant que sa propre requête n'a pas abouti, même
  // avec des données de départ : sans cela, la grille afficherait son
  // squelette au lieu des produits déjà reçus du serveur.
  const showSkeleton = isLoading && !serverProducts;

  const updateFilters = (partial: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...partial, page: partial.page ?? 1 }));
  };

  return (
    <section id="produits" className="site-container px-4 py-10 md:py-14">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Tous les produits</h1>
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
          {/* Titres masqués : les filtres et les fiches (h3) restent sous un h2. */}
          <h2 className="sr-only">Filtres</h2>
          <ShopFilterPanel
            filters={filters}
            onFilterChange={updateFilters}
            categories={availableCategories}
            isLoadingCategories={isLoadingCategories}
          />
        </div>

        <div>
          <h2 className="sr-only">Produits</h2>
          <ProductGrid
            products={products}
            isLoading={showSkeleton}
            currentPage={filters.page}
            totalPages={totalPages}
            onPageChange={(page) => updateFilters({ page })}
          />
        </div>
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
