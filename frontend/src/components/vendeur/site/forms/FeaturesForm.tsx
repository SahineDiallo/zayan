'use client';
import { cockpitLabelClass } from '@/src/components/cockpit/Input';
import { FEATURE_ICONS, type SectionSettings } from '@/src/lib/storefront/types';
import { FEATURE_ICON } from '@/src/components/storefront/icons';
import ItemList from '../fields/ItemList';
import TextField from '../fields/TextField';
import type { FormProps } from './shared';

export default function FeaturesForm({ settings, onChange, error }: FormProps<SectionSettings['features']>) {
  return (
    <div className="space-y-4">
      <TextField label="Titre" optional value={settings.title} max={60} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <ItemList
        items={settings.items}
        onChange={(items) => onChange({ ...settings, items })}
        min={2}
        max={4}
        itemName="Atout"
        addLabel="Ajouter un atout"
        error={error('items')}
        onAdd={(): SectionSettings['features']['items'][number] => ({ icon: 'coeur', title: '', text: '' })}
        render={(item, index, update) => {
          const at = (path: string) => error(`items[${index}].${path}`);
          return (
            <>
              <fieldset>
                <legend className={cockpitLabelClass}>Pictogramme</legend>
                <div className="grid grid-cols-6 gap-1.5">
                  {FEATURE_ICONS.map((icon) => {
                    const { icon: Icon, label } = FEATURE_ICON[icon];
                    const active = item.icon === icon;
                    return (
                      <label
                        key={icon}
                        title={label}
                        className={`grid aspect-square cursor-pointer place-items-center rounded-lg border has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-cockpit-primary-container ${
                          active ? 'border-cockpit-primary-container bg-cockpit-primary-container/10 text-cockpit-primary-container' : 'border-cockpit-outline-variant/40 text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
                        }`}
                      >
                        <input type="radio" name={`feature-icon-${index}`} className="sr-only" checked={active} onChange={() => update({ ...item, icon })} />
                        <Icon className="h-4 w-4" aria-hidden />
                        <span className="sr-only">{label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <TextField label="Titre" value={item.title} max={40} error={at('title')} onChange={(title) => update({ ...item, title })} />
              <TextField label="Texte" optional multiline rows={2} value={item.text} max={120} error={at('text')} onChange={(text) => update({ ...item, text })} />
            </>
          );
        }}
      />
    </div>
  );
}
