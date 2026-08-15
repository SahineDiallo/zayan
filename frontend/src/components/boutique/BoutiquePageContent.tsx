// src/components/boutique/BoutiquePageContent.tsx
'use client';

import FilterSidebar from '@/src/components/shop/FilterSidebar';
import ProductGrid from '@/src/components/shop/ProductGrid';
import CategoryCards from '@/src/components/shop/CategoryCard';
import Link from 'next/link';
import { Filters, useProducts } from '@/src/hooks/useFilteredProducts';
import { useCategories } from '@/src/hooks/useCategoryData';

interface BoutiquePageContentProps {
  category: string;
  filters: Filters;
  onFilterChange: (filters: Partial<Filters>) => void;
  isPending: boolean;
}

export default function BoutiquePageContent({
  category,
  filters,
  onFilterChange,
  isPending
}: BoutiquePageContentProps) {
  
  const { 
    activeCategoryDetails,
    availableCategories,
    isLoading: isLoadingCategories 
  } = useCategories(category);
  
  const { 
    products, 
    totalPages,
    totalCount,
    isLoading: isLoadingProducts,
    error
  } = useProducts(category, filters);

  const handlePageChange = (page: number) => {
    onFilterChange({ page });
  };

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
            <Link href="/boutique" className="text-muted-foreground hover:text-foreground">
              Boutique
            </Link>
            {activeCategoryDetails && (
              <>
                <span className="text-muted-foreground">/</span>
                <span className="font-medium text-foreground">
                  {activeCategoryDetails.name}
                </span>
              </>
            )}
          </nav>
        </div>

        {/* Category Header */}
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
            activeCategory={category}
          />
        </section>

        {/* Main Content Area - REMOVED items-start */}
        <div className="flex flex-col lg:flex-row gap-8">
          
          {/* Sticky Sidebar - Added self-start */}
          <aside className="hidden lg:block w-64 shrink-0 self-start">
            <div className="sticky top-8 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 4rem)' }}>
              <FilterSidebar 
                categories={availableCategories}
                filters={filters}
                onFilterChange={onFilterChange}
                isLoading={isLoadingCategories}
              />
            </div>
          </aside>

          {/* Products Section (Scrollable) */}
          <div className="flex-1 min-w-0 w-full">
            
            {/* Results Count */}
            {!isLoadingProducts && products.length > 0 && (
              <div className="mb-6">
                <div className="inline-block bg-primary/10 text-primary px-4 py-2 rounded-lg text-sm">
                  ⭐️ {totalCount} produit{totalCount > 1 ? 's' : ''} trouvé{totalCount > 1 ? 's' : ''}
                </div>
              </div>
            )}

            {/* Error State */}
            {error && (
              <div className="bg-destructive/10 text-destructive px-4 py-3 rounded-lg mb-6">
                <p className="font-medium">Une erreur est survenue</p>
                <p className="text-sm mt-1">Impossible de charger les produits. Veuillez réessayer.</p>
              </div>
            )}

            {/* Product Grid with Loading Overlay */}
            <div className={isPending ? 'opacity-50 pointer-events-none transition-opacity' : ''}>
              <ProductGrid 
                products={products}
                isLoading={isLoadingProducts}
                currentPage={filters.page}
                totalPages={totalPages}
                onPageChange={handlePageChange}
              />
            </div>
            
            {/* Empty State */}
            {!isLoadingProducts && !error && products.length === 0 && (
              <div className="text-center py-20">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
                  <svg 
                    className="w-8 h-8 text-muted-foreground" 
                    fill="none" 
                    viewBox="0 0 24 24" 
                    stroke="currentColor"
                  >
                    <path 
                      strokeLinecap="round" 
                      strokeLinejoin="round" 
                      strokeWidth={2} 
                      d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" 
                    />
                  </svg>
                </div>
                <p className="text-lg font-medium text-foreground mb-2">
                  Aucun produit trouvé
                </p>
                <p className="text-sm text-muted-foreground mb-4">
                  Essayez de modifier vos critères de recherche
                </p>
                <button
                  onClick={() => onFilterChange({ 
                    search: '', 
                    categories: [], 
                    subcategories: [],
                    minPrice: 0,
                    maxPrice: 200,
                    page: 1 
                  })}
                  className="inline-flex items-center justify-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-primary hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}