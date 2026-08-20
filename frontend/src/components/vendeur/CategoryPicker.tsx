'use client';

import { useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { useCategories, type Category } from '@/src/hooks/useCategoryData';
import { labelClass } from '@/src/lib/formStyles';

interface CategoryPickerProps {
  value: { pkId: string; name: string } | null;
  onChange: (category: { pkId: string; name: string }) => void;
}

const CategoryPicker = ({ value, onChange }: CategoryPickerProps) => {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<Category[]>([]);
  const currentSlug = path.length ? path[path.length - 1].slug : null;
  const { availableCategories, isLoading } = useCategories(currentSlug);

  const drillInto = (category: Category) => setPath((prev) => [...prev, category]);
  const jumpTo = (index: number) => setPath((prev) => prev.slice(0, index + 1));
  const jumpToRoot = () => setPath([]);

  const select = (category: Category) => {
    onChange({ pkId: category.pkId, name: category.name });
    setOpen(false);
  };

  return (
    <div>
      <label className={labelClass}>
        Catégorie <span className="text-discount">*</span>
      </label>
      {!open ? (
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
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] p-3">
          <div className="flex items-center flex-wrap gap-1 text-xs text-body mb-3 pb-2 border-b border-[#f0f0f0]">
            <button type="button" onClick={jumpToRoot} className="hover:text-primary hover:underline">
              Toutes les catégories
            </button>
            {path.map((cat, i) => (
              <span key={cat.pkId} className="flex items-center gap-1">
                <ChevronRight className="w-3 h-3" />
                <button type="button" onClick={() => jumpTo(i)} className="hover:text-primary hover:underline">
                  {cat.name}
                </button>
              </span>
            ))}
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-6 text-body">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : availableCategories.length === 0 ? (
            <p className="text-sm text-body py-3 text-center">Aucune sous-catégorie ici.</p>
          ) : (
            <ul className="max-h-64 overflow-y-auto divide-y divide-[#f0f0f0]">
              {availableCategories.map((cat) => (
                <li key={cat.pkId} className="flex items-center justify-between py-1.5">
                  <button
                    type="button"
                    onClick={() => select(cat)}
                    className="text-sm text-foreground hover:text-primary transition-colors text-left flex-1"
                  >
                    {cat.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => drillInto(cat)}
                    aria-label={`Explorer ${cat.name}`}
                    className="p-1 text-body hover:text-primary transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-2 text-xs font-semibold text-body hover:text-foreground"
          >
            Fermer
          </button>
        </div>
      )}
    </div>
  );
};

export default CategoryPicker;
