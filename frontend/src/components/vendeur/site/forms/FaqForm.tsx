'use client';
import type { SectionSettings } from '@/src/lib/storefront/types';
import ItemList from '../fields/ItemList';
import TextField from '../fields/TextField';
import type { FormProps } from './shared';

export default function FaqForm({ settings, onChange, error }: FormProps<SectionSettings['faq']>) {
  return (
    <div className="space-y-4">
      <TextField label="Titre" optional value={settings.title} max={60} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <ItemList
        items={settings.items}
        onChange={(items) => onChange({ ...settings, items })}
        min={1}
        max={12}
        itemName="Question"
        addLabel="Ajouter une question"
        error={error('items')}
        onAdd={() => ({ question: '', answer: '' })}
        render={(item, index, update) => {
          const at = (path: string) => error(`items[${index}].${path}`);
          return (
            <>
              <TextField label="Question" value={item.question} max={150} error={at('question')} onChange={(question) => update({ ...item, question })} />
              <TextField label="Réponse" multiline rows={4} value={item.answer} max={800} error={at('answer')} onChange={(answer) => update({ ...item, answer })} />
            </>
          );
        }}
      />
    </div>
  );
}
