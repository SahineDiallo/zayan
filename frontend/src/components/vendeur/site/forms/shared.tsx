'use client';
// Pièces communes aux formulaires : props, bouton (texte + lien), nombre de produits.

import { useId } from 'react';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { ProductCount, SiteLink } from '@/src/lib/storefront/types';
import LinkPicker from '../fields/LinkPicker';
import TextField from '../fields/TextField';

export type FormProps<S> = {
  settings: S;
  onChange: (settings: S) => void;
  /** Erreur du serveur au chemin donné, relatif aux réglages de la section. */
  error: (path: string) => string | undefined;
};

export function ButtonFields({
  label,
  link,
  onChange,
  error,
  prefix = '',
  required = false,
}: {
  label: string;
  link: SiteLink | null;
  onChange: (button: { button_label: string; button_link: SiteLink | null }) => void;
  error: (path: string) => string | undefined;
  prefix?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-3 rounded-lg bg-cockpit-surface-low p-3">
      <TextField
        label="Texte du bouton"
        optional={!required}
        value={label}
        max={30}
        error={error(`${prefix}button_label`)}
        hint={required ? undefined : 'Un bouton a un texte et un lien, ou ni l’un ni l’autre.'}
        onChange={(value) => onChange({ button_label: value, button_link: link })}
      />
      <LinkPicker
        label="Lien du bouton"
        optional={!required}
        value={link}
        error={error(`${prefix}button_link`)}
        onChange={(value) => onChange({ button_label: label, button_link: value })}
      />
    </div>
  );
}

export function CountField({ value, onChange }: { value: ProductCount; onChange: (value: ProductCount) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={cockpitLabelClass}>
        Nombre de produits
      </label>
      <select id={id} value={value} onChange={(event) => onChange(Number(event.target.value) as ProductCount)} className={cockpitInputClass}>
        {[4, 8, 12].map((count) => (
          <option key={count} value={count}>
            {count} produits
          </option>
        ))}
      </select>
    </div>
  );
}
