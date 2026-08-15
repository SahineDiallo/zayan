// app/boutique/page.tsx
'use client';

import { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import FilterSidebar from '@/src/components/shop/FilterSidebar';
import ProductGrid from '@/src/components/shop/ProductGrid';
import { useCategories } from '@/src/hooks/useCategoryData';
import Link from 'next/link';
import CategoryCards from '@/src/components/shop/CategoryCard';
import { useProducts, Filters } from '@/src/hooks/useFilteredProducts';

const defaultFilters: Filters = {
  search: '',
  page: 1,
  categories: [],
  subcategories: [],
  minPrice: 0,
  maxPrice: 200,
  sortBy: 'featured',
};

export default function BoutiquePage() {
  const {
    isLoading: isLoadingCategories,
    activeCategoryDetails,
    availableCategories
  } = useCategories(null);

  const [currentPage, setCurrentPage] = useState(1);
  const { products, totalPages, isLoading: isLoadingProducts } = useProducts(null, { ...defaultFilters, page: currentPage });
  const firstProduct = products?.[0];
  
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        {/* Breadcrumb */}
        <div className="mb-6 lg:mb-8">
          <nav className="flex items-center gap-2 text-sm">
            <Link href="/" className="text-muted-foreground hover:text-foreground">
              Accueil
            </Link>
            <span className="text-muted-foreground">/</span>
            {activeCategoryDetails ? (
              <>
                <Link href="/boutique" className="text-muted-foreground hover:text-foreground">
                  Boutique
                </Link>
                <span className="text-muted-foreground">/</span>
                <span className="font-medium text-foreground">
                  {activeCategoryDetails.name}
                </span>
              </>
            ) : (
              <span className="font-medium text-foreground">Boutique</span>
            )}
          </nav>
        </div>

        {/* Category Cards Section */}
        <section className="mb-8 lg:mb-12">
          <h1 className="font-serif text-3xl md:text-4xl lg:text-5xl font-medium mb-6 md:mb-8">
            {activeCategoryDetails 
              ? activeCategoryDetails.name.toUpperCase()
              : 'NOS CATÉGORIES'
            }
          </h1>
          
          <CategoryCards
            categories={availableCategories}
            isLoading={isLoadingCategories}
            activeCategory={activeCategoryDetails?.slug}
          />
        </section>

        {/* Main Content Area */}
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar (Left) - Desktop only */}
          <div className="hidden lg:block w-64 shrink-0">
            <FilterSidebar 
              categories={availableCategories}
              isLoadingCategories={isLoadingCategories}
            />
          </div>

          {/* Mobile Filter Button */}
          <div className="lg:hidden mb-4">
            <button className="w-full py-2 px-4 border border-border rounded-lg flex items-center justify-center gap-2 text-sm hover:bg-secondary/50 transition-colors">
              <SlidersHorizontal className="w-4 h-4" />
              Filtres & Catégories
            </button>
          </div>

          {/* Main Content (Right) */}
          <div className="flex-1 min-w-0">
            {/* Page Title for Products */}
            {activeCategoryDetails && (
              <div className="mb-6">
                <h2 className="text-2xl font-bold text-foreground">
                  Produits {activeCategoryDetails.name}
                </h2>
                {firstProduct && (
                  <div className="inline-block mt-2 bg-primary/10 text-primary px-4 py-2 rounded-lg text-sm">
                    ⭐️ Produit Phare
                  </div>
                )}
              </div>
            )}

            {/* Loading states */}
            {isLoadingCategories && !activeCategoryDetails && (
              <div className="animate-pulse space-y-4">
                <div className="h-8 bg-gray-200 rounded w-1/3"></div>
                <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              </div>
            )}

            {/* Loading states for categories */}
            {isLoadingCategories && !activeCategoryDetails && (
              <div className="animate-pulse space-y-4">
                <div className="h-8 bg-gray-200 rounded w-1/3"></div>
                <div className="h-4 bg-gray-200 rounded w-1/4"></div>
              </div>
            )}

            {/* Product Grid - Now handles its own loading skeleton */}
            <ProductGrid
              products={products}
              isLoading={isLoadingProducts}
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />

            {/* No products message */}
            {/* {!isLoadingProducts && products?.length === 0 && (
              activeCategoryDetails ? (
                <div className="text-center py-20 text-muted-foreground">
                  Aucun produit trouvé {filters.search ? `pour "${filters.search}"` : 'dans cette catégorie'}.
                  {(filters.categories.length > 0 || filters.subcategories.length > 0 || 
                    filters.priceRange[0] > 0 || filters.priceRange[1] < 200) ? (
                    <p className="text-sm mt-2">
                      Essayez de modifier vos filtres pour voir plus de produits
                    </p>
                  ) : null}
                </div>
              ) : !filters.search ? (
                <div className="text-center py-20">
                  <p className="text-muted-foreground mb-4">Sélectionnez une catégorie pour voir les produits</p>
                  <p className="text-sm text-muted-foreground">
                    Cliquez sur une catégorie ci-dessus pour afficher les produits correspondants
                  </p>
                </div>
              ) : (
                <div className="text-center py-20 text-muted-foreground">
                  Aucun produit trouvé pour "{filters.search}"
                  <p className="text-sm mt-2">
                    Essayez d'autres termes de recherche ou modifiez vos filtres
                  </p>
                </div>
              )
            )} */}
          </div>
        </div>
      </div>
    </div>
  );
}