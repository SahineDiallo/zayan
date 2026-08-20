'use client';

import { SlidersHorizontal } from 'lucide-react';
import Select from '@/src/components/ui/select';
import type { Filters } from '@/src/hooks/useFilteredProducts';

const SORT_OPTIONS: { value: Filters['sortBy']; label: string }[] = [
  { value: 'featured', label: 'Par défaut' },
  { value: 'newest', label: 'Nouveautés' },
  { value: 'price-asc', label: 'Prix croissant' },
  { value: 'price-desc', label: 'Prix décroissant' },
];

interface ShopToolbarProps {
  resultCount: number;
  sortBy: Filters['sortBy'];
  onSortChange: (sortBy: Filters['sortBy']) => void;
  onOpenMobileFilters: () => void;
}

const ShopToolbar = ({ resultCount, sortBy, onSortChange, onOpenMobileFilters }: ShopToolbarProps) => {
  return (
    <div className="flex items-center justify-between gap-4 mb-6 pb-4 border-b border-[#eee]">
      <button
        type="button"
        onClick={onOpenMobileFilters}
        className="lg:hidden flex items-center gap-2 text-sm font-semibold text-foreground border border-[#e0e0e0] rounded-[5px] px-3 py-2 hover:border-primary transition-colors"
      >
        <SlidersHorizontal className="w-4 h-4" />
        Filtrer
      </button>

      <p className="hidden lg:block text-sm text-body">
        {resultCount} produit{resultCount > 1 ? 's' : ''}
      </p>

      <Select
        value={sortBy}
        onChange={(e) => onSortChange(e.target.value as Filters['sortBy'])}
        wrapperClassName="w-auto min-w-[170px] ml-auto"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
};

export default ShopToolbar;
