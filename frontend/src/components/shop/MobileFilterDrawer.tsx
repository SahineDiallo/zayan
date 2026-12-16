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
  showCategories?: boolean;
}

const MobileFilterDrawer = ({
  open,
  onOpenChange,
  filters,
  onFilterChange,
  categories,
  isLoadingCategories,
  showCategories = true,
}: MobileFilterDrawerProps) => {
  const clearFilters = () => onFilterChange({ categories: [], minPrice: 0, maxPrice: 0 });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="bg-[var(--surface,#fff)] w-full sm:max-w-sm flex flex-col p-0">
        <SheetHeader className="p-5 border-b border-[var(--line,#eee)] text-left">
          <SheetTitle>Filtrer</SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5">
          <ShopFilterPanel
            filters={filters}
            onFilterChange={onFilterChange}
            categories={categories}
            isLoadingCategories={isLoadingCategories}
            showCategories={showCategories}
          />
        </div>

        <div className="p-5 border-t border-[var(--line,#eee)] flex gap-3">
          <button
            type="button"
            onClick={clearFilters}
            className="flex-1 text-center border border-[var(--line,#e0e0e0)] hover:border-primary transition-colors text-sm font-semibold py-2.5 rounded-[5px]"
          >
            Effacer
          </button>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 text-center bg-action hover:bg-action-dark transition-colors text-on-action text-sm font-semibold py-2.5 rounded-[5px]"
          >
            Appliquer
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default MobileFilterDrawer;
