'use client';

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/src/components/ui/sheet';
import ShopFilterPanel from './ShopFilterPanel';
import type { Category } from '@/src/hooks/useCategoryData';
import type { Filters } from '@/src/hooks/useFilteredProducts';

interface MobileFilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: Filters;
  onFilterChange: (filters: Partial<Filters>) => void;
  categories: Category[];
  isLoadingCategories: boolean;
}

const MobileFilterDrawer = ({
  open,
  onOpenChange,
  filters,
  onFilterChange,
  categories,
  isLoadingCategories,
}: MobileFilterDrawerProps) => {
  const clearFilters = () => onFilterChange({ categories: [], minPrice: 0, maxPrice: 0 });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="bg-white w-full sm:max-w-sm flex flex-col p-0">
        <SheetHeader className="p-5 border-b border-[#eee] text-left">
          <SheetTitle>Filtrer</SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5">
          <ShopFilterPanel
            filters={filters}
            onFilterChange={onFilterChange}
            categories={categories}
            isLoadingCategories={isLoadingCategories}
          />
        </div>

        <div className="p-5 border-t border-[#eee] flex gap-3">
          <button
            type="button"
            onClick={clearFilters}
            className="flex-1 text-center border border-[#e0e0e0] hover:border-primary transition-colors text-sm font-semibold py-2.5 rounded-[5px]"
          >
            Effacer
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 text-center bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold py-2.5 rounded-[5px]"
          >
            Appliquer
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default MobileFilterDrawer;
