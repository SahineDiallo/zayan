'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/src/components/ui/dialog';
import { useCategories, type Category } from '@/src/hooks/useCategoryData';
import { labelClass } from '@/src/lib/formStyles';
import { Skeleton } from '@/src/components/ui/skeleton';

interface CategoryPickerProps {
  value: { pkId: string; name: string } | null;
  onChange: (category: { pkId: string; name: string }) => void;
}

interface CategoryTreeRowProps {
  category: Category;
  depth: number;
  selectedId: string | null;
  expandedIds: Set<string>;
  onSelect: (category: Category) => void;
  onToggleExpand: (id: string) => void;
}

// Every level is directly selectable — clicking a category's name picks it
// (parent or leaf, either is a valid category for a product), while the
// chevron only expands/collapses to look inside without selecting.
const CategoryTreeRow = ({ category, depth, selectedId, expandedIds, onSelect, onToggleExpand }: CategoryTreeRowProps) => {
  const hasChildren = Boolean(category.children && category.children.length > 0);
  const isExpanded = expandedIds.has(category.pkId);
  const isSelected = category.pkId === selectedId;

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
        <button
          type="button"
          onClick={() => onSelect(category)}
          className={`flex-1 text-left text-sm py-1.5 px-1.5 rounded-[3px] transition-colors ${
            isSelected ? 'bg-primary/10 text-primary font-semibold' : 'text-foreground hover:bg-primary/5'
          }`}
        >
          {category.name}
        </button>
      </div>

      {hasChildren && isExpanded && (
        <ul>
          {category.children!.map((child) => (
            <CategoryTreeRow
              key={child.pkId}
              category={child}
              depth={depth + 1}
              selectedId={selectedId}
              expandedIds={expandedIds}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

const CategoryPicker = ({ value, onChange }: CategoryPickerProps) => {
  const [open, setOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const { availableCategories, isLoading } = useCategories(null);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelect = (category: Category) => {
    onChange({ pkId: category.pkId, name: category.name });
    setOpen(false);
  };

  return (
    <div>
      <label className={labelClass}>
        Catégorie <span className="text-discount">*</span>
      </label>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full h-9 px-3.5 text-sm border border-[#e0e0e0] rounded-[3px] text-left flex items-center justify-between hover:border-primary transition-colors"
      >
        <span className={value ? 'text-foreground' : 'text-body'}>
          {value ? value.name : 'Choisir une catégorie...'}
        </span>
        <ChevronRight className="w-4 h-4 text-body shrink-0" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl bg-white max-h-[80vh] flex flex-col">
          <DialogTitle className="text-lg font-semibold text-foreground">Choisir une catégorie</DialogTitle>

          {isLoading ? (
            <div className="space-y-2.5 py-1">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-3.5 w-2/3" />
              ))}
            </div>
          ) : (
            <ul className="flex-1 overflow-y-auto space-y-0.5">
              {availableCategories.map((category) => (
                <CategoryTreeRow
                  key={category.pkId}
                  category={category}
                  depth={0}
                  selectedId={value?.pkId ?? null}
                  expandedIds={expandedIds}
                  onSelect={handleSelect}
                  onToggleExpand={toggleExpand}
                />
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CategoryPicker;
