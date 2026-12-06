'use client';
import type { SectionSettings } from '@/src/lib/storefront/types';
import { useEditor } from '../EditorContext';
import CategoryPicker from '../fields/CategoryPicker';
import ImageField from '../fields/ImageField';
import ItemList from '../fields/ItemList';
import TextField from '../fields/TextField';
import type { FormProps } from './shared';

export default function CategoriesForm({ settings, onChange, error }: FormProps<SectionSettings['categories']>) {
  const { categories } = useEditor();
  const names = new Map(categories.map((category) => [category.pkId, category.name]));
  return (
    <div className="space-y-4">
      <TextField label="Titre" optional value={settings.title} max={60} error={error('title')} onChange={(title) => onChange({ ...settings, title })} />
      <ItemList
        items={settings.items}
        onChange={(items) => onChange({ ...settings, items })}
        min={2}
        max={8}
        itemName="Vignette"
        addLabel="Ajouter une catégorie"
        error={error('items')}
        onAdd={() => {
          const free = categories.find((category) => !settings.items.some((item) => item.category === category.pkId));
          return free ? { category: free.pkId, image: null, label: '' } : null;
        }}
        render={(item, index, update) => {
          const at = (path: string) => error(`items[${index}].${path}`);
          return (
            <>
              <CategoryPicker value={item.category} error={at('category')} onChange={(category) => update({ ...item, category })} />
              <TextField
                label="Nom affiché"
                optional
                value={item.label}
                max={40}
                placeholder={names.get(item.category)}
                error={at('label')}
                onChange={(label) => update({ ...item, label })}
              />
              <ImageField
                label="Image"
                optional
                value={item.image}
                error={at('image')}
                altError={at('image.alt')}
                onChange={(image) => update({ ...item, image })}
              />
            </>
          );
        }}
      />
    </div>
  );
}
