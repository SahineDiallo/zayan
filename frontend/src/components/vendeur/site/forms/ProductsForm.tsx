'use client';
import type { SectionSettings } from '@/src/lib/storefront/types';
import ProductPicker from '../fields/ProductPicker';
import TextField from '../fields/TextField';
import type { FormProps } from './shared';

export default function ProductsForm({ settings, onChange, error }: FormProps<SectionSettings['products']>) {
  return (
    <div className="space-y-4">
      <TextField label="Titre" optional value={settings.title} max={60} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <ProductPicker value={settings.products} error={error('products')} onChange={(products) => onChange({ ...settings, products })} />
    </div>
  );
}
