'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface QuartierMultiSelectProps {
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

const QuartierMultiSelect = ({ options, selected, onChange }: QuartierMultiSelectProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const needle = search.trim().toLocaleLowerCase('fr');
  const shown = needle ? options.filter((o) => o.toLocaleLowerCase('fr').includes(needle)) : options;
  // Une zone absente de la liste (village, autre ville...) peut être ajoutée telle quelle.
  const custom = search.trim();
  const canAddCustom =
    custom.length > 1 &&
    !options.some((o) => o.toLocaleLowerCase('fr') === needle) &&
    !selected.some((o) => o.toLocaleLowerCase('fr') === needle);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggle = (quartier: string) => {
    onChange(selected.includes(quartier) ? selected.filter((q) => q !== quartier) : [...selected, quartier]);
  };

  const label =
    selected.length === 0
      ? 'Choisir des quartiers ou des villes...'
      : selected.length === 1
        ? selected[0]
        : `${selected.length} zones sélectionnées`;

  return (
    <div ref={ref} className="relative font-cockpit-body">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative w-full h-9 pl-3.5 pr-9 text-sm text-left border border-cockpit-outline-variant/40 rounded-lg outline-none focus:border-cockpit-primary-container transition-colors bg-cockpit-surface-lowest cursor-pointer hover:border-cockpit-primary-container/60"
      >
        <span className={`truncate block ${selected.length === 0 ? 'text-cockpit-on-surface-variant' : 'text-cockpit-on-surface'}`}>{label}</span>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cockpit-on-surface-variant" />
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 rounded-xl shadow-lg py-1">
          <div className="px-2 pb-1 sticky top-0 bg-cockpit-surface-lowest">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (canAddCustom) {
                    onChange([...selected, custom]);
                    setSearch('');
                  }
                }
              }}
              placeholder="Rechercher ou saisir une zone..."
              aria-label="Rechercher une zone"
              className="w-full h-8 px-2.5 text-sm border border-cockpit-outline-variant/40 rounded-lg outline-none focus:border-cockpit-primary-container bg-cockpit-surface-lowest"
            />
          </div>
          {canAddCustom && (
            <button
              type="button"
              onClick={() => {
                onChange([...selected, custom]);
                setSearch('');
              }}
              className="w-full text-left px-3 py-2 text-sm text-cockpit-primary-container hover:bg-cockpit-surface-low"
            >
              + Ajouter « {custom} »
            </button>
          )}
          {selected.filter((q) => !options.includes(q)).map((q) => (
            <label key={q} className="flex items-center gap-2.5 px-3 py-2 text-sm text-cockpit-on-surface hover:bg-cockpit-surface-low cursor-pointer">
              <input type="checkbox" checked onChange={() => toggle(q)} className="w-4 h-4 accent-cockpit-primary-container" />
              {q}
            </label>
          ))}
          {shown.length === 0 && !canAddCustom ? (
            <p className="px-3 py-2 text-sm text-cockpit-on-surface-variant">
              {options.length === 0 ? 'Toutes ces zones sont déjà ajoutées.' : 'Aucune zone trouvée.'}
            </p>
          ) : (
            shown.map((quartier) => (
              <label
                key={quartier}
                className="flex items-center gap-2.5 px-3 py-2 text-sm text-cockpit-on-surface hover:bg-cockpit-surface-low cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(quartier)}
                  onChange={() => toggle(quartier)}
                  className="w-4 h-4 accent-cockpit-primary-container"
                />
                {quartier}
              </label>
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default QuartierMultiSelect;
