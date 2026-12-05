// app/boutique/page.tsx
'use client';

import { Suspense, useMemo, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PageLoading from '@/src/components/PageLoading';
import ShopHeader from '@/src/components/shop/ShopHeader';
import ShopToolbar from '@/src/components/shop/ShopToolbar';
import ShopFilterPanel from '@/src/components/shop/ShopFilterPanel';
import MobileFilterDrawer from '@/src/components/shop/MobileFilterDrawer';
import ActiveFilters, { type ActiveFilterChip } from '@/src/components/shop/ActiveFilters';
import ProductGrid from '@/src/components/shop/ProductGrid';
import { useCategories, type Category } from '@/src/hooks/useCategoryData';
import { useProducts, type Filters } from '@/src/hooks/useFilteredProducts';

const fmtFcfa = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;

// availableCategories is a tree (each category can carry its own nested
// children) — a plain top-level .find() misses anything selected below the
// root, so this walks down into children too.
const findCategoryBySlug = (categories: Category[], slug: string): Category | undefined => {
  for (const category of categories) {
    if (category.slug === slug) return category;
    if (category.children) {
      const found = findCategoryBySlug(category.children, slug);
      if (found) return found;
    }
  }
  return undefined;
};

function ShopContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { availableCategories, isLoading: isLoadingCategories } = useCategories(null);

  const filters: Filters = useMemo(() => ({
    search: searchParams.get('search') || '',
    page: parseInt(searchParams.get('page') || '1', 10),
    categories: (searchParams.get('categories') || '').split(',').map((s) => s.trim()).filter(Boolean),
    subcategories: [],
    minPrice: parseInt(searchParams.get('min_price') || '0', 10),
    maxPrice: parseInt(searchParams.get('max_price') || '0', 10),
    sortBy: (searchParams.get('sort') as Filters['sortBy']) || 'featured',
    promo: searchParams.get('promo') === '1',
  }), [searchParams]);

  const updateFilters = (partial: Partial<Filters>) => {
    const merged = { ...filters, ...partial };
    const params = new URLSearchParams(searchParams.toString());

    if (merged.search) params.set('search', merged.search); else params.delete('search');
    if (merged.categories.length) params.set('categories', merged.categories.join(',')); else params.delete('categories');
    if (merged.minPrice > 0) params.set('min_price', String(merged.minPrice)); else params.delete('min_price');
    if (merged.maxPrice > 0) params.set('max_price', String(merged.maxPrice)); else params.delete('max_price');
    if (merged.sortBy !== 'featured') params.set('sort', merged.sortBy); else params.delete('sort');
    if (merged.promo) params.set('promo', '1'); else params.delete('promo');

    // Any filter change resets pagination, except an explicit page change itself.
    if (partial.page !== undefined) {
      params.set('page', String(partial.page));
    } else {
      params.delete('page');
    }

    startTransition(() => {
      router.push(`/boutique?${params.toString()}`, { scroll: false });
    });
  };

  const { products, totalPages, totalCount, isLoading: isLoadingProducts } = useProducts('', filters);

  const activeCategoryName = filters.categories.length === 1
    ? findCategoryBySlug(availableCategories, filters.categories[0])?.name
    : undefined;

  const clearAll = () =>
    updateFilters({ search: '', categories: [], minPrice: 0, maxPrice: 0, promo: false });

  const filterChips: ActiveFilterChip[] = [];

  if (filters.search) {
    filterChips.push({
      key: 'search',
      label: `« ${filters.search} »`,
      onRemove: () => updateFilters({ search: '' }),
    });
  }

  for (const slug of filters.categories) {
    const name = findCategoryBySlug(availableCategories, slug)?.name ?? slug;
    filterChips.push({
      key: `category-${slug}`,
      label: name,
      onRemove: () => updateFilters({ categories: filters.categories.filter((s) => s !== slug) }),
    });
  }

  if (filters.minPrice > 0 || filters.maxPrice > 0) {
    const label =
      filters.minPrice > 0 && filters.maxPrice > 0
        ? `${fmtFcfa(filters.minPrice)} – ${fmtFcfa(filters.maxPrice)}`
        : filters.minPrice > 0
          ? `À partir de ${fmtFcfa(filters.minPrice)}`
          : `Jusqu'à ${fmtFcfa(filters.maxPrice)}`;
    filterChips.push({ key: 'price', label, onRemove: () => updateFilters({ minPrice: 0, maxPrice: 0 }) });
  }

  if (filters.promo) {
    filterChips.push({ key: 'promo', label: 'Promotions', onRemove: () => updateFilters({ promo: false }) });
  }

  return (
    <div className="min-h-screen bg-background">
      <ShopHeader activeCategoryName={activeCategoryName} />

      <div className="site-container px-4 py-8 md:py-10">
        <ShopToolbar
          resultCount={totalCount}
          sortBy={filters.sortBy}
          onSortChange={(sortBy) => updateFilters({ sortBy })}
          onOpenMobileFilters={() => setMobileFiltersOpen(true)}
        />

        <ActiveFilters chips={filterChips} onClearAll={clearAll} />

        <div className="lg:flex lg:gap-10 lg:items-start">
          <aside className="hidden lg:block w-64 shrink-0 sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto">
            <ShopFilterPanel
              filters={filters}
              onFilterChange={updateFilters}
              categories={availableCategories}
              isLoadingCategories={isLoadingCategories}
            />
          </aside>

          <div className="flex-1 min-w-0">
            <ProductGrid
              products={products}
              isLoading={isLoadingProducts || isPending}
              currentPage={filters.page}
              totalPages={totalPages}
              onPageChange={(page) => updateFilters({ page })}
            />

            {!isLoadingProducts && products.length === 0 && (
              <div className="text-center py-20">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
                  <span className="text-4xl">🛍️</span>
                </div>
                <p className="text-lg font-medium text-foreground mb-2">Aucun produit disponible</p>
                <p className="text-sm text-muted-foreground">Revenez bientôt pour découvrir nos nouveaux produits</p>
              </div>
            )}
          </div>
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
    </div>
  );
}

// useSearchParams lit l'adresse, que le serveur ne connaît pas quand il prépare
// la page à l'avance : ce contenu s'affiche dans le navigateur, et le serveur
// envoie l'écran de chargement à sa place (exigé par `next build`).
export default function ShopPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <ShopContent />
    </Suspense>
  );
}
