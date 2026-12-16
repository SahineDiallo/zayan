'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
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
  // Arrivée par le lien de recherche de l'en-tête (?recherche=1) : le champ
  // prend le focus.
  focusSearch?: boolean;
  // Texte cherché depuis le menu de la boutique (?q=…).
  initialSearch?: string;
  // Page d'une catégorie (/categorie/<slug>) : son titre, ce qui s'affiche
  // dessous (fil d'Ariane, sous-catégories) et la catégorie de base, qui
  // inclut ses sous-catégories. Le filtre par catégorie est alors masqué.
  title?: string;
  breadcrumb?: ReactNode;
  lead?: ReactNode;
  baseCategory?: string;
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
const VendorProductCatalog = ({
  vendorSlug,
  initialCategories = [],
  initialProducts,
  focusSearch = false,
  initialSearch = '',
  title = 'Tous les produits',
  breadcrumb,
  lead,
  baseCategory,
}: VendorProductCatalogProps) => {
  const [initialFilters] = useState<Filters>(() => {
    const start = initialCategories.length ? { ...DEFAULT_FILTERS, categories: initialCategories } : DEFAULT_FILTERS;
    return initialSearch ? { ...start, search: initialSearch } : start;
  });
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [search, setSearch] = useState(initialSearch);
  const { availableCategories, isLoading: isLoadingCategories } = useVendorCategoriesTree(baseCategory ? null : vendorSlug);

  // Tant que le visiteur n'a touché à aucun filtre, `filters` est encore
  // l'objet de départ lui-même : les produits chargés par le serveur valent
  // pour ces filtres-là seulement.
  const serverProducts = filters === initialFilters ? initialProducts ?? undefined : undefined;
  const { products, isLoading, totalPages } = useProducts(baseCategory ?? '', { ...filters, vendor: vendorSlug }, serverProducts);
  // SWR garde isLoading vrai tant que sa propre requête n'a pas abouti, même
  // avec des données de départ : sans cela, la grille afficherait son
  // squelette au lieu des produits déjà reçus du serveur.
  const showSkeleton = isLoading && !serverProducts;

  // La recherche part 300 ms après la dernière frappe. Même texte : les
  // filtres restent le même objet (produits du serveur gardés).
  useEffect(() => {
    const value = search.trim();
    const timer = window.setTimeout(
      () => setFilters((prev) => (prev.search === value ? prev : { ...prev, search: value, page: 1 })),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  const updateFilters = (partial: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...partial, page: partial.page ?? 1 }));
  };

  return (
    <section id="produits" className="site-container px-4 py-10 md:py-14">
      {breadcrumb}
      <div className={`flex items-center justify-between ${lead ? 'mb-4' : 'mb-6'}`}>
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">{title}</h1>
        <button
          type="button"
          onClick={() => setMobileFiltersOpen(true)}
          className="md:hidden flex items-center gap-1.5 text-sm font-medium border border-[var(--line,#e0e0e0)] rounded-[5px] px-3 py-2"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Filtres
        </button>
      </div>

      {lead}

      <div className="relative mb-6 md:ml-[calc(220px+2rem)] md:max-w-md">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted,#6b7280)]" />
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Rechercher un produit"
          aria-label="Rechercher un produit"
          enterKeyHint="search"
          autoFocus={focusSearch}
          className="h-11 w-full rounded-[var(--radius-button,5px)] border border-[var(--line,#e0e0e0)] bg-[var(--surface,#fff)] pl-10 pr-3 text-base text-[var(--ink,inherit)] placeholder:text-[var(--ink-muted,#6b7280)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--link,currentColor)]"
        />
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
            showCategories={!baseCategory}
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
        showCategories={!baseCategory}
      />
    </section>
  );
};

export default VendorProductCatalog;
