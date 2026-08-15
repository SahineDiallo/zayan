// src/components/shop/CategoryFilterDrawer.tsx
'use client';

import { useState, useEffect } from 'react';
import { X, ChevronRight, Check } from 'lucide-react';
import { Filters } from '@/src/hooks/useFilteredProducts';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';
import { useCategories } from '@/src/hooks/useCategoryData';
import { useIsMobile } from '@/src/hooks/use-mobile';
import { AnimatePresence, motion } from 'framer-motion';
import { Drawer, DrawerClose, DrawerContent, DrawerFooter, DrawerHeader, DrawerTitle } from '../ui/drawer';


interface CategoryFilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categoryId?: string;
  filters: Filters;
  onFilterChange: (filters: Partial<Filters>) => void;
}

const CategoryFilterDrawer = ({ 
  open, 
  onOpenChange, 
  categoryId,
  filters,
  onFilterChange
}: CategoryFilterDrawerProps) => {
  const isMobile = useIsMobile();
  const [activeCategory, setActiveCategory] = useState<string | null>(categoryId || null);
  
  // Fetch all root categories
  const { availableCategories, isLoading } = useCategories(null);
  
  // Fetch subcategories for active category
  const { availableCategories: subcategories, isLoading: isLoadingSubcategories } = useCategories(activeCategory);

  // Update active category when categoryId prop changes
  useEffect(() => {
    if (categoryId) {
      setActiveCategory(categoryId);
    }
  }, [categoryId]);

  const currentCategory = availableCategories.find((c) => c.slug === activeCategory);
  const selectedCount = filters?.subcategories?.length;

  const handleSubcategoryClick = (subcategorySlug: string) => {
    const newSubcategories = filters?.subcategories?.includes(subcategorySlug)
      ? filters?.subcategories?.filter(s => s !== subcategorySlug)
      : [...filters.subcategories, subcategorySlug];
    
    onFilterChange({ 
      subcategories: newSubcategories,
      page: 1 // Reset to first page when filters change
    });
  };

  const handleClearAll = () => {
    onFilterChange({ 
      categories: [],
      subcategories: [],
      search: '',
      minPrice: 0,
      maxPrice: 200,
      page: 1
    });
  };

  const handleApply = () => {
    onOpenChange(false);
  };

  const FilterContent = () => (
    <div className="flex flex-col h-full">
      {/* Category Navigation */}
      <div className="flex border-b border-border">
        {/* Left: Parent Categories */}
        <div className="w-1/3 border-r border-border bg-secondary/30">
          <nav className="py-2">
            {isLoading ? (
              // Loading skeleton
              <div className="space-y-2 p-2">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-10 bg-muted/50 rounded animate-pulse" />
                ))}
              </div>
            ) : availableCategories.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">
                Aucune catégorie
              </div>
            ) : (
              availableCategories.map((category) => (
                <button
                  key={category.pkId}
                  onClick={() => setActiveCategory(category.slug)}
                  className={`w-full px-4 py-3 text-left text-sm transition-colors flex items-center justify-between ${
                    activeCategory === category.slug
                      ? 'bg-background font-medium text-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-background/50'
                  }`}
                >
                  <span>{category.name}</span>
                  <ChevronRight className={`w-4 h-4 transition-opacity ${
                    activeCategory === category.slug ? 'opacity-100' : 'opacity-0'
                  }`} />
                </button>
              ))
            )}
          </nav>
        </div>

        {/* Right: Subcategories */}
        <div className="w-2/3 p-4 overflow-y-auto max-h-[50vh] md:max-h-100">
          <AnimatePresence mode="wait">
            {isLoadingSubcategories ? (
              // Loading skeleton for subcategories
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-10 bg-muted/50 rounded animate-pulse" />
                ))}
              </div>
            ) : currentCategory && subcategories.length > 0 ? (
              <motion.div
                key={currentCategory.slug}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-2"
              >
                <h3 className="font-medium text-sm uppercase tracking-wide mb-4">
                  {currentCategory.name}
                </h3>
                
                {/* "All" option */}
                <button
                  onClick={() => onFilterChange({ 
                    categories: [currentCategory.slug],
                    subcategories: [],
                    page: 1
                  })}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm transition-all ${
                    filters.categories.includes(currentCategory.slug) && filters.subcategories.length === 0
                      ? 'bg-primary/10 text-foreground font-medium'
                      : 'hover:bg-secondary/50 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span>Tous les {currentCategory.name}</span>
                </button>

                {/* Subcategories */}
                {subcategories.map((sub) => {
                  const isSelected = filters.subcategories.includes(sub.slug);
                  return (
                    <button
                      key={sub.pkId}
                      onClick={() => handleSubcategoryClick(sub.slug)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm transition-all ${
                        isSelected
                          ? 'bg-primary/10 text-foreground font-medium'
                          : 'hover:bg-secondary/50 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span>{sub.name}</span>
                      <div className="flex items-center gap-2">
                        {isSelected && (
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            className="w-5 h-5 rounded-full bg-primary flex items-center justify-center"
                          >
                            <Check className="w-3 h-3 text-primary-foreground" />
                          </motion.div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </motion.div>
            ) : currentCategory && subcategories.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center text-muted-foreground py-8"
              >
                <p className="text-sm">Aucune sous-catégorie disponible</p>
              </motion.div>
            ) : (
              <div className="text-center text-muted-foreground py-8">
                <p className="text-sm">Sélectionnez une catégorie</p>
              </div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );

  // Mobile: Use Drawer (bottom sheet)
  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[85vh]">
          <DrawerHeader className="border-b border-border pb-4">
            <div className="flex items-center justify-between">
              <DrawerTitle className="font-serif text-xl">Filtrer par Catégorie</DrawerTitle>
              <DrawerClose asChild>
                <Button variant="ghost" size="icon">
                  <X className="w-5 h-5" />
                </Button>
              </DrawerClose>
            </div>
            {selectedCount > 0 && (
              <p className="text-sm text-muted-foreground mt-1">
                {selectedCount} filtre{selectedCount > 1 ? 's' : ''} sélectionné{selectedCount > 1 ? 's' : ''}
              </p>
            )}
          </DrawerHeader>

          <div className="flex-1 overflow-hidden">
            <FilterContent />
          </div>

          <DrawerFooter className="border-t border-border pt-4 flex-row gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={handleClearAll}
              disabled={selectedCount === 0}
            >
              Effacer tout
            </Button>
            <Button className="flex-1" onClick={handleApply}>
              Appliquer {selectedCount > 0 && `(${selectedCount})`}
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    );
  }

  // Desktop: Use Dialog (modal)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 gap-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b border-border">
          <div className="flex items-center justify-between">
            <DialogTitle className="font-serif text-2xl">Filtrer par Catégorie</DialogTitle>
          </div>
          {selectedCount > 0 && (
            <p className="text-sm text-muted-foreground">
              {selectedCount} filtre{selectedCount > 1 ? 's' : ''} sélectionné{selectedCount > 1 ? 's' : ''}
            </p>
          )}
        </DialogHeader>

        {/* <FilterContent /> */}

        <DialogFooter className="p-6 pt-4 border-t border-border flex-row gap-3 sm:justify-between">
          <Button
            variant="outline"
            onClick={handleClearAll}
            disabled={selectedCount === 0}
          >
            Effacer tout
          </Button>
          <Button onClick={handleApply}>
            Appliquer les filtres {selectedCount > 0 && `(${selectedCount})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CategoryFilterDrawer;