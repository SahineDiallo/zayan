'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Skeleton } from '@/src/components/ui/skeleton';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import type { Category } from '@/src/hooks/useCategoryData';
import type { Filters } from '@/src/hooks/useFilteredProducts';

interface ShopFilterPanelProps {
  filters: Filters;
  onFilterChange: (filters: Partial<Filters>) => void;
  categories: Category[];
  isLoadingCategories: boolean;
}

interface CategoryTreeItemProps {
  category: Category;
  depth: number;
  selected: string[];
  expandedIds: Set<string>;
  onToggleSelect: (slug: string) => void;
  onToggleExpand: (id: string) => void;
}

// Recursive row: a category can be nested arbitrarily deep (today's real
// data goes 3 levels — e.g. Maquillage → Yeux → Mascara). The expand
// chevron and the checkbox are independent actions: opening a node to look
// inside it doesn't select it, and selecting it doesn't force it open.
const CategoryTreeItem = ({ category, depth, selected, expandedIds, onToggleSelect, onToggleExpand }: CategoryTreeItemProps) => {
  const hasChildren = Boolean(category.children && category.children.length > 0);
  const isExpanded = expandedIds.has(category.pkId);

  return (
    <li>
      <div className="flex items-center gap-1.5" style={{ paddingLeft: `${depth * 16}px` }}>
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpand(category.pkId)}
            aria-label={isExpanded ? `Réduire ${category.name}` : `Développer ${category.name}`}
            aria-expanded={isExpanded}
            className="shrink-0 p-0.5 text-body hover:text-primary transition-colors"
          >
            <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <label className="flex items-center gap-2.5 text-sm text-body hover:text-foreground transition-colors cursor-pointer py-0.5">
          <input
            type="checkbox"
            checked={selected.includes(category.slug)}
            onChange={() => onToggleSelect(category.slug)}
            className="w-4 h-4 accent-primary shrink-0"
          />
          {category.name}
        </label>
      </div>

      {hasChildren && isExpanded && (
        <ul>
          {category.children!.map((child) => (
            <CategoryTreeItem
              key={child.pkId}
              category={child}
              depth={depth + 1}
              selected={selected}
              expandedIds={expandedIds}
              onToggleSelect={onToggleSelect}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

const ShopFilterPanel = ({ filters, onFilterChange, categories, isLoadingCategories }: ShopFilterPanelProps) => {
  const [minPriceInput, setMinPriceInput] = useState(filters.minPrice > 0 ? String(filters.minPrice) : '');
  const [maxPriceInput, setMaxPriceInput] = useState(filters.maxPrice > 0 ? String(filters.maxPrice) : '');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const toggleCategory = (slug: string) => {
    const next = filters.categories.includes(slug)
      ? filters.categories.filter((s) => s !== slug)
      : [...filters.categories, slug];
    onFilterChange({ categories: next });
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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
          <ul className="space-y-3">
            {['w-2/3', 'w-1/2', 'w-3/4', 'w-1/2', 'w-2/3', 'w-3/5'].map((w, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <Skeleton className="w-4 h-4 shrink-0" />
                <Skeleton className={`h-3.5 ${w}`} />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-1">
            {categories.map((category) => (
              <CategoryTreeItem
                key={category.pkId}
                category={category}
                depth={0}
                selected={filters.categories}
                expandedIds={expandedIds}
                onToggleSelect={toggleCategory}
                onToggleExpand={toggleExpand}
              />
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
