'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/src/components/ui/dialog';
import { useCategories, type Category } from '@/src/hooks/useCategoryData';
import { Skeleton } from '@/src/components/ui/skeleton';

interface CategoryBrowseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CategoryBrowseModal = ({ open, onOpenChange }: CategoryBrowseModalProps) => {
  const [path, setPath] = useState<Category[]>([]);
  const currentSlug = path.length ? path[path.length - 1].slug : null;
  const { availableCategories, isLoading } = useCategories(open ? currentSlug : null);

  const drillInto = (category: Category) => setPath((prev) => [...prev, category]);
  const jumpTo = (index: number) => setPath((prev) => prev.slice(0, index + 1));
  const jumpToRoot = () => setPath([]);

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) setPath([]);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl bg-white">
        <DialogTitle className="text-lg font-semibold text-foreground">Catégories</DialogTitle>

        <div className="flex items-center flex-wrap gap-1 text-xs text-body pb-3 border-b border-[#f0f0f0]">
          <button type="button" onClick={jumpToRoot} className="font-semibold hover:text-primary hover:underline">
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
          <div className="divide-y divide-[#f0f0f0]">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 py-2.5">
                <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            ))}
          </div>
        ) : availableCategories.length === 0 ? (
          <p className="text-sm text-body py-8 text-center">Aucune sous-catégorie ici.</p>
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto divide-y divide-[#f0f0f0]">
            {availableCategories.map((cat) => (
              <li key={cat.pkId} className="flex items-center gap-2">
                <Link
                  href={`/boutique?categories=${cat.slug}`}
                  onClick={() => handleOpenChange(false)}
                  className="flex-1 flex items-center gap-3 py-2.5 group min-w-0"
                >
                  <span className="relative w-9 h-9 rounded-full overflow-hidden shrink-0 bg-[#f8f8f8]">
                    {cat.image && <Image src={cat.image} alt={cat.name} fill sizes="36px" className="object-cover" />}
                  </span>
                  <span className="text-sm text-foreground group-hover:text-primary transition-colors truncate">{cat.name}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => drillInto(cat)}
                  aria-label={`Explorer ${cat.name}`}
                  className="p-2 text-body hover:text-primary transition-colors shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CategoryBrowseModal;
