'use client';
import { Star } from 'lucide-react';
import { cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { SectionSettings } from '@/src/lib/storefront/types';
import { useDocumentRoom } from '../EditorContext';
import ItemList from '../fields/ItemList';
import TextField from '../fields/TextField';
import type { FormProps } from './shared';

export default function TestimonialsForm({ settings, onChange, error }: FormProps<SectionSettings['testimonials']>) {
  const { ask } = useDocumentRoom('testimonials');
  return (
    <div className="space-y-4">
      <p className="text-sm text-cockpit-on-surface-variant">Recopiez les mots de vraies clientes, avec leur accord.</p>
      <TextField label="Titre" optional value={settings.title} max={60} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <ItemList
        items={settings.items}
        onChange={(items) => onChange({ ...settings, items })}
        min={1}
        max={8}
        itemName="Témoignage"
        addLabel="Ajouter un témoignage"
        error={error('items')}
        onAdd={() => (ask(1) ? { author: '', quote: '', rating: 5 } : null)}
        render={(item, index, update) => {
          const at = (path: string) => error(`items[${index}].${path}`);
          return (
            <>
              <TextField label="Témoignage" multiline value={item.quote} max={280} error={at('quote')} onChange={(quote) => update({ ...item, quote })} />
              <TextField label="Nom" value={item.author} max={80} placeholder="Fatou, Dakar" error={at('author')} onChange={(author) => update({ ...item, author })} />
              <fieldset>
                <legend className={cockpitLabelClass}>Note</legend>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <label key={rating} className="cursor-pointer rounded p-0.5 text-cockpit-warning has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-cockpit-primary-container">
                      <input
                        type="radio"
                        name={`rating-${index}`}
                        className="sr-only"
                        checked={item.rating === rating}
                        onChange={() => update({ ...item, rating })}
                      />
                      <Star className="h-6 w-6" fill={rating <= item.rating ? 'currentColor' : 'none'} aria-hidden />
                      <span className="sr-only">{`${rating} sur 5`}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          );
        }}
      />
    </div>
  );
}
