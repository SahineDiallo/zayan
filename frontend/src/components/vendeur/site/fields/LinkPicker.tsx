'use client';
// Choix d'un lien : une page du site, un produit, une catégorie, une gamme,
// WhatsApp ou une adresse web en https://.

import { useId } from 'react';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { LinkKind, SiteLink } from '@/src/lib/storefront/types';
import { useEditor } from '../EditorContext';
import { FieldError } from './TextField';

const KINDS: { kind: LinkKind; label: string }[] = [
  { kind: 'page', label: 'Une page du site' },
  { kind: 'product', label: 'Un produit' },
  { kind: 'category', label: 'Une catégorie' },
  { kind: 'gamme', label: 'Une gamme' },
  { kind: 'whatsapp', label: 'WhatsApp' },
  { kind: 'url', label: 'Une adresse web' },
];

const PAGES = [
  { value: '/', label: 'Accueil' },
  { value: '/boutique', label: 'Boutique' },
  { value: '/a-propos', label: 'À propos' },
  { value: '/contact', label: 'Contact' },
];

export default function LinkPicker({
  label,
  value,
  onChange,
  error,
  optional = false,
}: {
  label: string;
  value: SiteLink | null;
  onChange: (link: SiteLink | null) => void;
  error?: string;
  optional?: boolean;
}) {
  const id = useId();
  const { vendor, products, categories, gammes } = useEditor();
  const options: Record<'product' | 'category' | 'gamme', { value: string; label: string }[]> = {
    product: products.map((product) => ({ value: product.pkId, label: product.name })),
    category: categories.map((category) => ({ value: category.pkId, label: category.name })),
    gamme: gammes.filter((gamme) => gamme.is_active).map((gamme) => ({ value: gamme.pkId, label: gamme.name })),
  };

  const changeKind = (kind: string) => {
    if (!kind) return onChange(null);
    const next = kind as LinkKind;
    if (next === 'page') return onChange({ kind: next, value: '/boutique' });
    if (next === 'whatsapp' || next === 'url') return onChange({ kind: next, value: '' });
    onChange({ kind: next, value: options[next][0]?.value ?? '' });
  };

  return (
    <div className="space-y-2">
      <label htmlFor={id} className={cockpitLabelClass}>
        {label}
        {optional && <span className="font-normal"> (facultatif)</span>}
      </label>
      <select id={id} value={value?.kind ?? ''} onChange={(event) => changeKind(event.target.value)} className={cockpitInputClass}>
        {optional && <option value="">Aucun lien</option>}
        {KINDS.map((item) => (
          <option key={item.kind} value={item.kind}>
            {item.label}
          </option>
        ))}
      </select>
      {value?.kind === 'page' && (
        <select aria-label="Page" value={value.value} onChange={(event) => onChange({ kind: 'page', value: event.target.value })} className={cockpitInputClass}>
          {PAGES.map((page) => (
            <option key={page.value} value={page.value}>
              {page.label}
            </option>
          ))}
        </select>
      )}
      {value && (value.kind === 'product' || value.kind === 'category' || value.kind === 'gamme') && (
        options[value.kind].length > 0 ? (
          <select
            aria-label={KINDS.find((item) => item.kind === value.kind)?.label}
            value={value.value}
            onChange={(event) => onChange({ kind: value.kind, value: event.target.value })}
            className={cockpitInputClass}
          >
            {options[value.kind].map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-xs text-cockpit-on-surface-variant">Rien à proposer pour l’instant dans votre boutique.</p>
        )
      )}
      {value?.kind === 'url' && (
        <input
          type="url"
          inputMode="url"
          aria-label="Adresse web"
          placeholder="https://…"
          value={value.value}
          maxLength={500}
          onChange={(event) => onChange({ kind: 'url', value: event.target.value.trim() })}
          className={cockpitInputClass}
        />
      )}
      {value?.kind === 'whatsapp' && (
        <p className="text-xs text-cockpit-on-surface-variant">
          {vendor.whatsapp_number
            ? 'Ouvre une discussion avec le numéro WhatsApp de votre boutique.'
            : 'Ajoutez d’abord un numéro WhatsApp dans les paramètres de votre boutique.'}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
