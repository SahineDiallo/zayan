'use client';
// Liste d'éléments d'une section (diapositives, tuiles, atouts,
// témoignages, questions) : ajouter, retirer, monter, descendre.

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { FieldError } from './TextField';

const iconButton =
  'grid h-8 w-8 place-items-center rounded-md text-cockpit-on-surface-variant hover:bg-cockpit-surface-high hover:text-cockpit-on-surface disabled:pointer-events-none disabled:opacity-30';

export default function ItemList<T>({
  items,
  onChange,
  min,
  max,
  itemName,
  addLabel,
  onAdd,
  render,
  error,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  min: number;
  max: number;
  /** « Diapositive », « Question »… suivi du numéro. */
  itemName: string;
  addLabel: string;
  /** Nouvel élément, ou null si l'ajout est refusé (limite de l'offre). */
  onAdd: () => T | null;
  render: (item: T, index: number, update: (item: T) => void) => ReactNode;
  error?: string;
}) {
  const move = (index: number, offset: -1 | 1) => {
    const next = [...items];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <fieldset key={index} className="rounded-xl border border-cockpit-outline-variant/40 p-3">
          <legend className="sr-only">{`${itemName} ${index + 1}`}</legend>
          <div className="mb-2 flex items-center gap-1">
            <span aria-hidden className="flex-1 text-xs font-semibold text-cockpit-on-surface-variant">
              {`${itemName} ${index + 1}`}
            </span>
            <button type="button" aria-label={`Monter : ${itemName} ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)} className={iconButton}>
              <ArrowUp className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" aria-label={`Descendre : ${itemName} ${index + 1}`} disabled={index === items.length - 1} onClick={() => move(index, 1)} className={iconButton}>
              <ArrowDown className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label={`Retirer : ${itemName} ${index + 1}`}
              disabled={items.length <= min}
              onClick={() => onChange(items.filter((_, position) => position !== index))}
              className={iconButton}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="space-y-3">{render(item, index, (next) => onChange(items.map((old, position) => (position === index ? next : old))))}</div>
        </fieldset>
      ))}
      <FieldError id="" message={error} />
      {items.length < max ? (
        <button
          type="button"
          onClick={() => {
            const item = onAdd();
            if (item !== null) onChange([...items, item]);
          }}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-cockpit-outline-variant/70 text-sm font-semibold text-cockpit-on-surface hover:bg-cockpit-surface-low"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {addLabel}
        </button>
      ) : (
        <p className="text-center text-xs text-cockpit-on-surface-variant">{`${max} au plus.`}</p>
      )}
    </div>
  );
}
