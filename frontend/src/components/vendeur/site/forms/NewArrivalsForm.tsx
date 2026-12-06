'use client';
import type { SectionSettings } from '@/src/lib/storefront/types';
import TextField from '../fields/TextField';
import { CountField, type FormProps } from './shared';

export default function NewArrivalsForm({ settings, onChange, error }: FormProps<SectionSettings['new_arrivals']>) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-cockpit-on-surface-variant">Vos produits les plus récents s’affichent ici automatiquement.</p>
      <TextField label="Titre" optional value={settings.title} max={60} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <CountField value={settings.count} onChange={(count) => onChange({ ...settings, count })} />
    </div>
  );
}
