// app/boutique/page.tsx
'use client';

import { useState, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import HeroBanner from '@/src/components/boutique/HeroBanner';
import CategoryPills from '@/src/components/shop/CategoryPills';
import ProductSection from '@/src/components/shop/ProductSection';
import CategoryFilterDrawer from '@/src/components/boutique/CategoryFilterDrawer';
import { Button } from '@/src/components/ui/button';
import { useCategories } from '@/src/hooks/useCategoryData';
import { useProducts, type Filters } from '@/src/hooks/useFilteredProducts';
import ShopCategoriesGrid from '@/src/components/shop/ShopCategoryGrid';

export default function ShopPage() {
  const searchParams = useSearchParams();
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>();

  // Fetch all categories (pass null to get root categories)
  const { availableCategories, isLoading: isLoadingCategories } = useCategories(null);

  const urlSearch = searchParams.get('search') || '';
  const urlCategories = useMemo(() => {
    const raw = searchParams.get('categories');
    return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
  }, [searchParams]);
  const urlSort = (searchParams.get('sort') as Filters['sortBy']) || 'featured';
  const urlPromo = searchParams.get('promo') === '1';
  const isFiltered = Boolean(urlSearch || urlCategories.length || urlPromo);

  const {
    products,
    isLoading: isLoadingProducts
  } = useProducts('', {
    search: urlSearch,
    page: 1,
    categories: urlCategories,
    subcategories: [],
    minPrice: 0,
    maxPrice: 200,
    sortBy: urlSort,
    promo: urlPromo,
  });
  // Group products for different sections
  const newProducts = useMemo(() => 
    products.filter(p => p.is_new), 
    [products]
  );
  
  const bestSellers = useMemo(() => 
    products.filter(p => p.is_best_seller), 
    [products]
  );

    const gammeProducts = useMemo(() => 
    products.filter(p => p.is_gamme), [products]
  );
  // Filter products by active category
  const filteredProducts = useMemo(() => {
    if (!activeCategory) return products;
    return products.filter(p => 
      p.category.name.toLowerCase().includes(activeCategory.toLowerCase()) ||
      activeCategory.includes(p.category.name.toLowerCase())
    );
  }, [products, activeCategory]);


  const urlFilterTitle = urlPromo
    ? 'Offres spéciales'
    : urlSearch
    ? `Résultats pour « ${urlSearch} »`
    : urlCategories.length
    ? urlCategories.join(', ').replace(/-/g, ' ')
    : '';

  const handleResetCategory = () => {
    setActiveCategory('');
    setSelectedCategoryId(undefined);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 md:py-8">

        {/* Hero Banner Section */}
        <HeroBanner />
        <div className='py-8 md:py-12 lg:px-4 pb-0 inset-0 bg-linear-to-b from-white via-gray-100 to-gray-200/50'>

            <CategoryPills 
                categories={availableCategories}
                activeCategory={activeCategory}
                isLoading={isLoadingCategories}
            />
            {/* Categories Grid Section with Gradient */}
            <ShopCategoriesGrid
                newProducts={newProducts}
                gammeProducts={gammeProducts}
                bestSellers={bestSellers}
            />
        </div>
        {/* Main Content */}
        <div className="w-full">
          {/* Active Category / URL Filter Title */}
          {(activeCategory || isFiltered) && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6"
            >
              <div className="flex items-center justify-between">
                <h1 className="font-serif text-2xl md:text-3xl font-medium capitalize">
                  {activeCategory ? activeCategory.replace(/-/g, ' ') : urlFilterTitle}
                </h1>
                {activeCategory ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetCategory}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-4 h-4 mr-1" />
                    Réinitialiser
                  </Button>
                ) : (
                  <Link
                    href="/boutique"
                    className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"
                  >
                    <X className="w-4 h-4 mr-1" />
                    Réinitialiser
                  </Link>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-1">
                {(activeCategory ? filteredProducts.length : products.length)} produit{(activeCategory ? filteredProducts.length : products.length) > 1 ? 's' : ''}
              </p>
            </motion.div>
          )}

          {/* Loading State */}
          {isLoadingProducts && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="animate-pulse">
                  <div className="aspect-3/4 bg-muted rounded-lg" />
                  <div className="mt-3 space-y-2">
                    <div className="h-3 bg-muted rounded w-1/3" />
                    <div className="h-4 bg-muted rounded w-3/4" />
                    <div className="h-3 bg-muted rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Product Sections */}
          {!isLoadingProducts && (
            <>
              {!activeCategory && !isFiltered ? (
                <>

                  {/* All Products */}
                  <ProductSection
                    title="Tous les Produits"
                    products={products}
                  />
                </>
              ) : activeCategory ? (
                /* Filtered Products (category pills) */
                <ProductSection
                  title=""
                  products={filteredProducts}
                  variant="featured"
                />
              ) : (
                /* Filtered Products (URL params: search / categories / promo) */
                <ProductSection
                  title=""
                  products={products}
                  variant="featured"
                />
              )}
            </>
          )}

          {/* Empty State */}
          {!isLoadingProducts && products.length === 0 && (
            <div className="text-center py-20">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-muted mb-4">
                <span className="text-4xl">🛍️</span>
              </div>
              <p className="text-lg font-medium text-foreground mb-2">
                {urlPromo ? 'Aucune offre en ce moment' : 'Aucun produit disponible'}
              </p>
              <p className="text-sm text-muted-foreground">
                {urlPromo
                  ? 'Revenez bientôt pour profiter de nos prochaines promotions'
                  : 'Revenez bientôt pour découvrir nos nouveaux produits'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Category Filter Drawer */}
      <CategoryFilterDrawer
        open={categoryDrawerOpen}
        onOpenChange={setCategoryDrawerOpen}
        categoryId={selectedCategoryId} 
      />
    </div>
  );
}