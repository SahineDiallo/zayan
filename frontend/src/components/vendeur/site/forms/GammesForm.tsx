'use client';
import type { SectionSettings } from '@/src/lib/storefront/types';
import GammePicker from '../fields/GammePicker';
import TextField from '../fields/TextField';
import type { FormProps } from './shared';

export default function GammesForm({ settings, onChange, error }: FormProps<SectionSettings['gammes']>) {
  return (
    <div className="space-y-4">
      <TextField label="Titre" optional value={settings.title} max={60} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <GammePicker value={settings.gammes} error={error('gammes')} onChange={(gammes) => onChange({ ...settings, gammes })} />
    </div>
  );
}
