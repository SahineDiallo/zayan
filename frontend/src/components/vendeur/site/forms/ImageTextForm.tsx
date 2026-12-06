'use client';
import { cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { SectionSettings } from '@/src/lib/storefront/types';
import ImageField from '../fields/ImageField';
import TextField from '../fields/TextField';
import { ButtonFields, type FormProps } from './shared';

export default function ImageTextForm({ settings, onChange, error }: FormProps<SectionSettings['image_text']>) {
  return (
    <div className="space-y-4">
      <ImageField
        label="Image"
        value={settings.image}
        error={error('image')}
        altError={error('image.alt')}
        onChange={(image) => onChange({ ...settings, image })}
      />
      <fieldset>
        <legend className={cockpitLabelClass}>Place de l’image</legend>
        <div className="flex gap-2">
          {(['left', 'right'] as const).map((position) => (
            <label
              key={position}
              className={`flex h-10 flex-1 cursor-pointer items-center justify-center rounded-lg border text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-cockpit-primary-container ${
                settings.image_position === position
                  ? 'border-cockpit-primary-container bg-cockpit-primary-container/5 text-cockpit-on-surface'
                  : 'border-cockpit-outline-variant/50 text-cockpit-on-surface-variant'
              }`}
            >
              <input
                type="radio"
                name="image-position"
                className="sr-only"
                checked={settings.image_position === position}
                onChange={() => onChange({ ...settings, image_position: position })}
              />
              {position === 'left' ? 'À gauche' : 'À droite'}
            </label>
          ))}
        </div>
      </fieldset>
      <TextField label="Titre" optional value={settings.title} max={80} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <TextField
        label="Texte"
        optional
        multiline
        rows={6}
        value={settings.text}
        max={600}
        hint="Les retours à la ligne sont gardés."
        error={error('text')}
        onChange={(text) => onChange({ ...settings, text })}
      />
      <ButtonFields label={settings.button_label} link={settings.button_link} error={error} onChange={(button) => onChange({ ...settings, ...button })} />
    </div>
  );
}
