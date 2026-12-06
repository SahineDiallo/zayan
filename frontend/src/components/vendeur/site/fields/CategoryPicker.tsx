'use client';
// Une catégorie où la boutique a des produits.

import { useId } from 'react';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { useEditor } from '../EditorContext';
import { FieldError } from './TextField';

export default function CategoryPicker({
  label = 'Catégorie',
  value,
  onChange,
  error,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = useId();
  const { categories } = useEditor();
  const known = categories.some((category) => category.pkId === value);
  return (
    <div>
      <label htmlFor={id} className={cockpitLabelClass}>
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={cockpitInputClass}>
        {!known && <option value={value}>Catégorie sans produit visible</option>}
        {categories.map((category) => (
          <option key={category.pkId} value={category.pkId}>
            {category.name}
          </option>
        ))}
      </select>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
