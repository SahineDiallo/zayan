'use client';

import { useState } from 'react';
import { Skeleton } from '@/src/components/ui/skeleton';
import CategoryDrilldown from '@/src/components/CategoryDrilldown';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import type { Category } from '@/src/hooks/useCategoryData';
import type { Filters } from '@/src/hooks/useFilteredProducts';

interface ShopFilterPanelProps {
  filters: Filters;
  onFilterChange: (filters: Partial<Filters>) => void;
  categories: Category[];
  isLoadingCategories: boolean;
  /** Faux sur la page d'une catégorie : on change de catégorie par ses liens, pas par un filtre. */
  showCategories?: boolean;
}

const ShopFilterPanel = ({ filters, onFilterChange, categories, isLoadingCategories, showCategories = true }: ShopFilterPanelProps) => {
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
      {showCategories && (
      <div>
        <h3 className="text-sm font-bold uppercase tracking-wide text-foreground mb-3">Catégories</h3>
        {isLoadingCategories ? (
          <ul className="space-y-3">
            {['w-2/3', 'w-1/2', 'w-3/4', 'w-1/2', 'w-2/3', 'w-3/5'].map((w, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <Skeleton className="w-4 h-4 shrink-0" />
                <Skeleton className={`h-3.5 ${w}`} />
              </li>
            ))}
          </ul>
        ) : (
          <CategoryDrilldown
            categories={categories}
            emptyMessage="Aucune sous-catégorie ici."
            renderItem={(category, { hasChildren, drillInto }) => (
              <div className="flex items-center gap-2.5 py-1 text-sm text-body">
                <input
                  type="checkbox"
                  checked={filters.categories.includes(category.slug)}
                  onChange={() => toggleCategory(category.slug)}
                  className="h-4 w-4 shrink-0 accent-primary"
                />
                <button
                  type="button"
                  onClick={hasChildren ? drillInto : () => toggleCategory(category.slug)}
                  className="flex-1 truncate text-left transition-colors hover:text-foreground"
                >
                  {category.name}
                </button>
              </div>
            )}
          />
        )}
      </div>
      )}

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
