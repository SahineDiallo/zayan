'use client';

import { X } from 'lucide-react';

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

interface ActiveFiltersProps {
  chips: ActiveFilterChip[];
  onClearAll: () => void;
}

// A persistent "here's what you're currently filtering by" strip — with
// several categories + a price range selectable, it's easy to lose track of
// what's actually applied. Each chip removes just that one filter; "Tout
// effacer" resets everything at once. Renders nothing when there's nothing active.
const ActiveFilters = ({ chips, onClearAll }: ActiveFiltersProps) => {
  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 mb-5 pb-5 border-b border-[#eee]">
      <span className="text-xs font-semibold uppercase tracking-wide text-body mr-0.5">Filtres :</span>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#e0e0e0] bg-white pl-3 pr-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary"
        >
          <span className="max-w-[160px] truncate">{chip.label}</span>
          <X className="h-3.5 w-3.5 shrink-0" />
        </button>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="ml-1 text-xs font-semibold text-body underline transition-colors hover:text-primary"
      >
        Tout effacer
      </button>
    </div>
  );
};

export default ActiveFilters;
