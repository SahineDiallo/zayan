'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Category } from '@/src/hooks/useCategoryData';

interface RenderItemContext {
  hasChildren: boolean;
  /** Call this (e.g. from a click on the category name) to drill into its children. */
  drillInto: () => void;
}

interface CategoryDrilldownProps {
  /** The list shown at the root (depth 0) — each item's own `children` powers drilling deeper. */
  categories: Category[];
  /** The selectable part of a row (checkbox+label, a select button, …). The chevron/back
   *  chrome around it is handled by this component — wire `ctx.drillInto` to the name itself
   *  so tapping the text also drills in when the category has children. */
  renderItem: (category: Category, ctx: RenderItemContext) => React.ReactNode;
  emptyMessage?: string;
  className?: string;
  /** Catégories déjà ouvertes au départ (ex. la famille de la catégorie choisie). */
  initialPath?: Category[];
}

// Amazon-style category drilldown: tapping the bold chevron on a row that has
// children swipes the whole list over to show just that category's children,
// with a back arrow + the parent's name at the top. Selecting an item (via
// renderItem) never changes the level — you stay drilled in until you tap
// back yourself.
const variants = {
  enter: (direction: number) => ({ x: direction > 0 ? '30%' : '-30%', opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction > 0 ? '-30%' : '30%', opacity: 0 }),
};

const CategoryDrilldown = ({ categories, renderItem, emptyMessage, className, initialPath }: CategoryDrilldownProps) => {
  const [path, setPath] = useState<Category[]>(initialPath ?? []);
  const [direction, setDirection] = useState(1);
  const [height, setHeight] = useState<number>();
  const measureRef = useRef<HTMLDivElement>(null);

  const current = path.length ? path[path.length - 1] : null;
  const list = useMemo(() => (current ? current.children ?? [] : categories), [current, categories]);

  useLayoutEffect(() => {
    if (measureRef.current) setHeight(measureRef.current.offsetHeight);
  }, [list]);

  const drillInto = (category: Category) => {
    setDirection(1);
    setPath((prev) => [...prev, category]);
  };

  const goBack = () => {
    setDirection(-1);
    setPath((prev) => prev.slice(0, -1));
  };

  return (
    <div className={className}>
      {current && (
        <button
          type="button"
          onClick={goBack}
          className="-ml-1 mb-2.5 flex items-center gap-1 text-sm font-semibold text-foreground transition-colors hover:text-primary"
        >
          <ChevronLeft className="h-4 w-4 shrink-0" />
          <span className="truncate">{current.name}</span>
        </button>
      )}

      <motion.div
        animate={{ height: height ?? 'auto' }}
        transition={{ duration: 0.2, ease: 'easeInOut' }}
        className="relative overflow-hidden"
      >
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={current?.pkId ?? 'root'}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
          >
            <div ref={measureRef}>
              {list.length === 0 ? (
                <p className="py-4 text-sm text-body">{emptyMessage ?? 'Aucune sous-catégorie.'}</p>
              ) : (
                <ul className="space-y-0.5">
                  {list.map((category) => {
                    const hasChildren = Boolean(category.children && category.children.length > 0);
                    const drill = () => drillInto(category);
                    return (
                      <li
                        key={category.pkId}
                        className="-mx-1 flex items-center gap-1 rounded-[4px] px-1 transition-colors hover:bg-black/[0.03]"
                      >
                        <div className="min-w-0 flex-1">{renderItem(category, { hasChildren, drillInto: drill })}</div>
                        {hasChildren && (
                          <button
                            type="button"
                            onClick={drill}
                            aria-label={`Explorer ${category.name}`}
                            className="shrink-0 p-1.5 text-foreground transition-colors hover:text-primary"
                          >
                            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

export default CategoryDrilldown;
