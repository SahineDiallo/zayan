'use client';
import type { SectionSettings } from '@/src/lib/storefront/types';
import ImageField from '../fields/ImageField';
import TextField from '../fields/TextField';
import { ButtonFields, type FormProps } from './shared';

export default function PromoForm({ settings, onChange, error }: FormProps<SectionSettings['promo']>) {
  return (
    <div className="space-y-4">
      <TextField label="Titre" value={settings.title} max={80} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <TextField label="Texte" optional multiline value={settings.text} max={160} error={error('text')} onChange={(text) => onChange({ ...settings, text })} />
      <ButtonFields required label={settings.button_label} link={settings.button_link} error={error} onChange={(button) => onChange({ ...settings, ...button })} />
      <ImageField
        label="Image"
        optional
        value={settings.image}
        error={error('image')}
        altError={error('image.alt')}
        onChange={(image) => onChange({ ...settings, image })}
      />
    </div>
  );
}
