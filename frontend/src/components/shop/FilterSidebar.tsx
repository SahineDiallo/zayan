// components/shop/FilterSidebar.tsx
'use client';

import { useState, useCallback, memo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, ChevronDown, X, Check } from 'lucide-react';
import { Input } from '@/src/components/ui/input';
import { Slider } from '@/src/components/ui/slider';
import { useAppDispatch, useAppSelector } from '@/src/store/hook';
import {
  setSearchFilter,
  setPriceRange,
  clearFilters,
  setSubcategories,
  setCategories,
} from '@/src/store/slices/shopSlice';
import debounce from 'lodash/debounce';

interface Category {
  pkId: string;
  name: string;
  slug: string;
  children?: Category[];
}

interface FilterSidebarProps {
  categories?: Category[];
  onFilterChange: (filters: any) => void;
  isLoadingCategories?: boolean;
}

// Memoize the component to prevent re-renders
const FilterSidebar = memo(({ categories, onFilterChange, isLoadingCategories }: FilterSidebarProps) => {
  const dispatch = useAppDispatch();
  
  const filters = useAppSelector((state) => state.shop.filters);
  const isLoadingProducts = useAppSelector((state) => state.shop.isLoadingProducts);
  
  // Initialize expanded groups with all category slugs so all accordions are open by default
  const initialExpandedGroups = categories?.map(c => c.slug) || [];
  const [expandedGroups, setExpandedGroups] = useState<string[]>(initialExpandedGroups);
  
  // Keep expandedGroups in sync if categories load asynchronously
  useEffect(() => {
    if (categories && categories.length > 0) {
      setExpandedGroups(categories.map(c => c.slug));
    }
  }, [categories]);

  const [searchValue, setSearchValue] = useState(filters.search);

  const toggleGroup = useCallback((groupName: string) => {
    setExpandedGroups((prev) =>
      prev.includes(groupName)
        ? prev.filter((g) => g !== groupName)
        : [...prev, groupName]
    );
  }, []);

  // Debounced search
  const debouncedSearch = useCallback(
    debounce((value: string) => {
      dispatch(setSearchFilter(value));
      onFilterChange({ search: value });
    }, 500),
    [dispatch, onFilterChange]
  );

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchValue(value);
    debouncedSearch(value);
  }, [debouncedSearch]);

  // Price change with debounce
  const handlePriceChange = useCallback(
    debounce((value: number[]) => {
      dispatch(setPriceRange([value[0], value[1]]));
      onFilterChange({ priceRange: [value[0], value[1]] });
    }, 300),
    [dispatch, onFilterChange]
  );

  const handleCategoryToggle = useCallback((slug: string) => {
    const newCategories = filters.categories.includes(slug)
      ? filters.categories.filter(c => c !== slug)
      : [...filters.categories, slug];
    
    dispatch(setCategories(newCategories));
    onFilterChange({ categories: newCategories });
  }, [filters.categories, dispatch, onFilterChange]);

  const handleSubcategoryToggle = useCallback((slug: string) => {
    const newSubcategories = filters.subcategories.includes(slug)
      ? filters.subcategories.filter(s => s !== slug)
      : [...filters.subcategories, slug];
    
    dispatch(setSubcategories(newSubcategories));
    onFilterChange({ subcategories: newSubcategories });
  }, [filters.subcategories, dispatch, onFilterChange]);

  const handleClearFilters = useCallback(() => {
    dispatch(clearFilters());
    onFilterChange({
      search: '',
      categories: [],
      subcategories: [],
      priceRange: [0, 200]
    });
  }, [dispatch, onFilterChange]);

  const hasActiveFilters =
    filters.search ||
    filters.categories.length > 0 ||
    filters.subcategories.length > 0 ||
    filters.priceRange[0] > 0 ||
    filters.priceRange[1] < 200;

  if (isLoadingCategories) {
    return (
      <aside className="w-full lg:w-64 shrink-0">
        {/* Loading skeleton */}
        <div className="mb-6">
          <div className="h-10 bg-secondary/50 rounded animate-pulse" />
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-6 w-32 bg-secondary/50 rounded animate-pulse" />
              <div className="space-y-2 ml-2">
                {[1, 2, 3].map((j) => (
                  <div key={j} className="h-4 w-24 bg-secondary/50 rounded animate-pulse" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-64 shrink-0 sticky top-4 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2 custom-scrollbar">
      {/* The sticky behavior is applied to the aside wrapper. 
          The overflow-y-auto allows the content inside to scroll 
          while the aside stays pinned to the screen. */}

      {/* Search with loading indicator */}
      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Rechercher..."
            value={searchValue}
            onChange={handleSearchChange}
            className="pl-10 bg-secondary/50 border-0 focus-visible:ring-1 focus-visible:ring-foreground"
            disabled={isLoadingProducts}
          />
          {isLoadingProducts && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
            </div>
          )}
        </div>
      </div>

      {/* Price Range */}
      <div className="mb-6 pb-6 border-b border-border">
        <h3 className="text-sm font-medium uppercase tracking-wide mb-4 text-foreground">
          Prix
        </h3>
        <Slider
          value={[filters.priceRange[0], filters.priceRange[1]]}
          onValueChange={handlePriceChange}
          max={200}
          min={0}
          step={5}
          className="mb-3"
          disabled={isLoadingProducts}
        />
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{filters.priceRange[0]}€</span>
          <span>{filters.priceRange[1]}€</span>
        </div>
      </div>

      {/* Clear Filters */}
      {hasActiveFilters && (
        <button
          onClick={handleClearFilters}
          disabled={isLoadingProducts}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <X className="w-3 h-3" />
          Effacer les filtres
        </button>
      )}

      {/* Category Filter Groups */}
      <nav className="space-y-6 relative">
        {categories && categories.length > 0 ? (
          categories.map((category) => {
            const isGroupExpanded = expandedGroups.includes(category.slug);
            const hasSubcategories = category.children && category.children.length > 0;
            const isCategoryActive = filters.categories.includes(category.slug);
            
            return (
              <div key={category.pkId} className="border-b border-border pb-4 last:border-0">
                {/* Main Category Header */}
                <button
                  onClick={() => toggleGroup(category.slug)}
                  disabled={isLoadingProducts}
                  className="flex items-center justify-between w-full text-left mb-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <input
                        type="checkbox"
                        id={`cat-${category.slug}`}
                        checked={isCategoryActive}
                        onChange={() => handleCategoryToggle(category.slug)}
                        className="sr-only peer"
                        disabled={isLoadingProducts}
                      />
                      <label
                        htmlFor={`cat-${category.slug}`}
                        className={`flex items-center justify-center w-4 h-4 border rounded-sm cursor-pointer transition-colors ${
                          isCategoryActive
                            ? 'bg-primary border-primary'
                            : 'bg-background border-border hover:border-foreground'
                        } ${isLoadingProducts ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {isCategoryActive && (
                          <Check className="w-3 h-3 text-primary-foreground" />
                        )}
                      </label>
                    </div>
                    <span className="text-sm font-medium uppercase tracking-wide text-foreground">
                      {category.name}
                    </span>
                  </div>
                  {hasSubcategories && (
                    <ChevronDown
                      className={`w-4 h-4 transition-transform ${
                        isGroupExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  )}
                </button>

                {/* Subcategories */}
                <AnimatePresence mode="wait">
                  {hasSubcategories && isGroupExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <ul className="mt-3 ml-6 space-y-2">
                        {category.children!.map((subcategory) => {
                          const isSubcategoryActive = filters.subcategories.includes(subcategory.slug);
                          
                          return (
                            <li key={subcategory.pkId}>
                              <label className="flex items-center gap-2 cursor-pointer group">
                                <div className="relative">
                                  <input
                                    type="checkbox"
                                    id={`sub-${subcategory.slug}`}
                                    checked={isSubcategoryActive}
                                    onChange={() => handleSubcategoryToggle(subcategory.slug)}
                                    className="sr-only peer"
                                    disabled={isLoadingProducts}
                                  />
                                  <div
                                    className={`flex items-center justify-center w-4 h-4 border rounded-sm transition-colors ${
                                      isSubcategoryActive
                                        ? 'bg-primary border-primary'
                                        : 'bg-background border-border group-hover:border-foreground'
                                    } ${isLoadingProducts ? 'opacity-50 cursor-not-allowed' : ''}`}
                                  >
                                    {isSubcategoryActive && (
                                      <Check className="w-3 h-3 text-primary-foreground" />
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`text-sm transition-colors ${
                                    isSubcategoryActive
                                      ? 'text-foreground font-medium'
                                      : 'text-muted-foreground group-hover:text-foreground'
                                  } ${isLoadingProducts ? 'opacity-50' : ''}`}
                                >
                                  {subcategory.name}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        ) : (
          <div className="space-y-4">
            {['BOUTIQUE', 'OUTILS', 'NETTOYANTS', 'TRAITEMENTS', 'HYDRATANTS'].map((groupName) => (
              <div key={groupName} className="border-b border-border pb-4">
                <span className="text-sm font-medium uppercase tracking-wide text-foreground">
                  {groupName}
                </span>
              </div>
            ))}
          </div>
        )}
      </nav>

      {/* Active Filters Display */}
      {(filters.categories.length > 0 || filters.subcategories.length > 0) && (
        <div className="mt-8 p-4 bg-secondary/30 rounded-lg">
          <h4 className="text-sm font-medium mb-2 text-foreground">Filtres actifs:</h4>
          <div className="flex flex-wrap gap-2">
            {filters.categories.map((slug) => {
              const category = categories?.find(c => c.slug === slug);
              return (
                <span
                  key={`active-cat-${slug}`}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-primary/20 text-primary rounded-full"
                >
                  {category?.name || slug}
                  <button
                    onClick={() => handleCategoryToggle(slug)}
                    className="ml-1 hover:text-primary/80"
                    disabled={isLoadingProducts}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
            {filters.subcategories.map((slug) => {
              let subcategoryName = slug;
              categories?.forEach(cat => {
                const found = cat.children?.find(child => child.slug === slug);
                if (found) subcategoryName = found.name;
              });
              
              return (
                <span
                  key={`active-sub-${slug}`}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-secondary text-foreground rounded-full"
                >
                  {subcategoryName}
                  <button
                    onClick={() => handleSubcategoryToggle(slug)}
                    className="ml-1 hover:text-foreground/80"
                    disabled={isLoadingProducts}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
});

FilterSidebar.displayName = 'FilterSidebar';

export default FilterSidebar;