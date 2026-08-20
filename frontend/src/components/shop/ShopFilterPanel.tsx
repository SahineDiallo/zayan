'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import type { Category } from '@/src/hooks/useCategoryData';
import type { Filters } from '@/src/hooks/useFilteredProducts';

interface ShopFilterPanelProps {
  filters: Filters;
  onFilterChange: (filters: Partial<Filters>) => void;
  categories: Category[];
  isLoadingCategories: boolean;
}

const ShopFilterPanel = ({ filters, onFilterChange, categories, isLoadingCategories }: ShopFilterPanelProps) => {
  const [minPriceInput, setMinPriceInput] = useState(filters.minPrice > 0 ? String(filters.minPrice) : '');
  const [maxPriceInput, setMaxPriceInput] = useState(filters.maxPrice > 0 ? String(filters.maxPrice) : '');

  const toggleCategory = (slug: string) => {
    const next = filters.categories.includes(slug)
      ? filters.categories.filter((s) => s !== slug)
      : [...filters.categories, slug];
    onFilterChange({ categories: next });
  };

  const applyPrice = () => {
    const min = minPriceInput ? Number(minPriceInput) : 0;
    const max = maxPriceInput ? Number(maxPriceInput) : 0;
    onFilterChange({ minPrice: min, maxPrice: max });
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-bold uppercase tracking-wide text-foreground mb-3">Catégories</h3>
        {isLoadingCategories ? (
          <div className="flex items-center justify-center py-6 text-body">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        ) : (
          <ul className="space-y-2.5">
            {categories.map((category) => (
              <li key={category.pkId}>
                <label className="flex items-center gap-2.5 text-sm text-body hover:text-foreground transition-colors cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.categories.includes(category.slug)}
                    onChange={() => toggleCategory(category.slug)}
                    className="w-4 h-4 accent-primary shrink-0"
                  />
                  {category.name}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="text-sm font-bold uppercase tracking-wide text-foreground mb-3">Prix (FCFA)</h3>
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <label className={labelClass}>Min</label>
            <input
              type="number"
              min="0"
              value={minPriceInput}
              onChange={(e) => setMinPriceInput(e.target.value)}
              onBlur={applyPrice}
              placeholder="0"
              className={inputClass}
            />
          </div>
          <div className="flex-1">
            <label className={labelClass}>Max</label>
            <input
              type="number"
              min="0"
              value={maxPriceInput}
              onChange={(e) => setMaxPriceInput(e.target.value)}
              onBlur={applyPrice}
              placeholder="Illimité"
              className={inputClass}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShopFilterPanel;
