'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/src/components/ui/dialog';
import CategoryDrilldown from '@/src/components/CategoryDrilldown';
import { useCategories, type Category } from '@/src/hooks/useCategoryData';
import { cockpitLabelClass } from '@/src/components/cockpit/Input';
import { Skeleton } from '@/src/components/ui/skeleton';

interface CategoryPickerProps {
  value: { pkId: string; name: string } | null;
  onChange: (category: { pkId: string; name: string }) => void;
}

const CategoryPicker = ({ value, onChange }: CategoryPickerProps) => {
  const [open, setOpen] = useState(false);
  const { availableCategories, isLoading } = useCategories(null);

  const handleSelect = (category: Category) => {
    onChange({ pkId: category.pkId, name: category.name });
    setOpen(false);
  };

  return (
    <div className="font-cockpit-body">
      <label className={cockpitLabelClass}>
        Catégorie <span className="text-cockpit-error">*</span>
      </label>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full h-9 px-3.5 text-sm border border-cockpit-outline-variant/40 rounded-lg text-left flex items-center justify-between hover:border-cockpit-primary-container transition-colors"
      >
        <span className={value ? 'text-cockpit-on-surface' : 'text-cockpit-on-surface-variant'}>
          {value ? value.name : 'Choisir une catégorie...'}
        </span>
        <ChevronRight className="w-4 h-4 text-cockpit-on-surface-variant shrink-0" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl bg-cockpit-surface-lowest max-h-[80vh] flex flex-col">
          <DialogTitle className="font-cockpit-display text-lg font-semibold text-cockpit-on-surface">Choisir une catégorie</DialogTitle>

          {isLoading ? (
            <div className="space-y-2.5 py-1">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-3.5 w-2/3" />
              ))}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              {/* Remounted every time the dialog opens so it always starts back at the root level. */}
              <CategoryDrilldown
                key={open ? 'open' : 'closed'}
                categories={availableCategories}
                emptyMessage="Aucune sous-catégorie ici."
                renderItem={(category, { hasChildren, drillInto }) => (
                  <button
                    type="button"
                    onClick={hasChildren ? drillInto : () => handleSelect(category)}
                    className={`w-full text-left text-sm py-1.5 px-1.5 rounded-lg transition-colors ${
                      category.pkId === value?.pkId ? 'bg-cockpit-primary-fixed/60 text-cockpit-primary-container font-semibold' : 'text-cockpit-on-surface'
                    }`}
                  >
                    {category.name}
                  </button>
                )}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CategoryPicker;
