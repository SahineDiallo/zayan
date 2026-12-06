'use client';
// Champ de texte de l'éditeur, avec son compteur (« 42 / 80 ») et l'erreur
// renvoyée par le serveur pour son chemin.

import { useId } from 'react';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1 text-xs text-cockpit-error">
      {message}
    </p>
  );
}

export default function TextField({
  label,
  value,
  onChange,
  max,
  error,
  multiline = false,
  rows = 3,
  placeholder,
  hint,
  optional = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  error?: string;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  hint?: string;
  optional?: boolean;
}) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    value,
    maxLength: max,
    placeholder,
    'aria-invalid': Boolean(error) || undefined,
    'aria-describedby': describedBy,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={cockpitLabelClass}>
          {label}
          {optional && <span className="font-normal"> (facultatif)</span>}
        </label>
        <span className={`text-[11px] tabular-nums ${value.length >= max ? 'text-cockpit-error' : 'text-cockpit-on-surface-variant'}`}>
          {value.length}&nbsp;/&nbsp;{max}
        </span>
      </div>
      {multiline ? (
        <textarea {...common} rows={rows} className={`${cockpitInputClass} h-auto py-2 leading-relaxed`} />
      ) : (
        <input {...common} type="text" className={cockpitInputClass} />
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-cockpit-on-surface-variant">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
