'use client';
// Choix ordonné de plusieurs éléments (produits, gammes) : la liste
// choisie, dans l'ordre d'affichage, et un menu pour en ajouter.

import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useId } from 'react';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { FieldError } from './TextField';

export type PickerOption = { value: string; label: string };

const iconButton =
  'grid h-7 w-7 place-items-center rounded-md text-cockpit-on-surface-variant hover:bg-cockpit-surface-high hover:text-cockpit-on-surface disabled:pointer-events-none disabled:opacity-30';

export default function OrderedPicker({
  label,
  options,
  value,
  onChange,
  min,
  max,
  addLabel,
  emptyText,
  canAdd = () => true,
  error,
}: {
  label: string;
  options: PickerOption[];
  value: string[];
  onChange: (value: string[]) => void;
  min: number;
  max: number;
  addLabel: string;
  emptyText: string;
  canAdd?: () => boolean;
  error?: string;
}) {
  const id = useId();
  const labels = new Map(options.map((option) => [option.value, option.label]));
  const remaining = options.filter((option) => !value.includes(option.value));
  const move = (index: number, offset: -1 | 1) => {
    const next = [...value];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    onChange(next);
  };
  return (
    <div>
      <p className={cockpitLabelClass}>
        {label} <span className="font-normal">({value.length}&nbsp;/&nbsp;{max})</span>
      </p>
      {value.length > 0 && (
        <ol className="mb-2 divide-y divide-cockpit-outline-variant/30 rounded-xl border border-cockpit-outline-variant/40">
          {value.map((item, index) => (
            <li key={item} className="flex items-center gap-1 py-1 pl-3 pr-1 text-sm text-cockpit-on-surface">
              <span className="min-w-0 flex-1 truncate">{labels.get(item) ?? 'Élément retiré de la boutique'}</span>
              <button type="button" aria-label={`Monter ${labels.get(item) ?? ''}`} disabled={index === 0} onClick={() => move(index, -1)} className={iconButton}>
                <ArrowUp className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button type="button" aria-label={`Descendre ${labels.get(item) ?? ''}`} disabled={index === value.length - 1} onClick={() => move(index, 1)} className={iconButton}>
                <ArrowDown className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`Retirer ${labels.get(item) ?? ''}`}
                disabled={value.length <= min}
                onClick={() => onChange(value.filter((other) => other !== item))}
                className={iconButton}
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
      {options.length === 0 ? (
        <p className="text-xs text-cockpit-on-surface-variant">{emptyText}</p>
      ) : value.length < max && remaining.length > 0 ? (
        <select
          id={id}
          aria-label={addLabel}
          value=""
          onChange={(event) => {
            if (event.target.value && canAdd()) onChange([...value, event.target.value]);
          }}
          className={cockpitInputClass}
        >
          <option value="">{addLabel}</option>
          {remaining.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
