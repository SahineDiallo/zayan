'use client';
import type { SectionSettings } from '@/src/lib/storefront/types';
import CategoryPicker from '../fields/CategoryPicker';
import TextField from '../fields/TextField';
import { CountField, type FormProps } from './shared';

export default function CategoryProductsForm({ settings, onChange, error }: FormProps<SectionSettings['category_products']>) {
  return (
    <div className="space-y-4">
      <CategoryPicker value={settings.category} error={error('category')} onChange={(category) => onChange({ ...settings, category })} />
      <TextField
        label="Titre"
        optional
        value={settings.title}
        max={60}
        hint="Sans titre, la section prend le nom de la catégorie."
        error={error('title')}
        onChange={(title) => onChange({ ...settings, title })}
      />
      <CountField value={settings.count} onChange={(count) => onChange({ ...settings, count })} />
    </div>
  );
}
