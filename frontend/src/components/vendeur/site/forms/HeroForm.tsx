'use client';
import type { HeroSlide, SectionSettings } from '@/src/lib/storefront/types';
import { useDocumentRoom } from '../EditorContext';
import ImageField from '../fields/ImageField';
import ItemList from '../fields/ItemList';
import TextField from '../fields/TextField';
import { ButtonFields, type FormProps } from './shared';

const EMPTY_SLIDE: HeroSlide = { image: null, title: '', text: '', button_label: '', button_link: null };

export default function HeroForm({ settings, onChange, error }: FormProps<SectionSettings['hero']>) {
  const { ask } = useDocumentRoom('banners');
  return (
    <ItemList
      items={settings.slides}
      onChange={(slides) => onChange({ slides })}
      min={1}
      max={5}
      itemName="Diapositive"
      addLabel="Ajouter une diapositive"
      onAdd={() => (ask(1) ? { ...EMPTY_SLIDE } : null)}
      error={error('slides')}
      render={(slide, index, update) => {
        const at = (path: string) => error(`slides[${index}].${path}`);
        return (
          <>
            <ImageField
              label="Image"
              optional
              value={slide.image}
              error={at('image')}
              altError={at('image.alt')}
              onChange={(image) => update({ ...slide, image })}
            />
            <TextField label="Titre" value={slide.title} max={80} error={at('title')} onChange={(title) => update({ ...slide, title })} />
            <TextField label="Texte" optional multiline value={slide.text} max={200} error={at('text')} onChange={(text) => update({ ...slide, text })} />
            <ButtonFields label={slide.button_label} link={slide.button_link} error={at} onChange={(button) => update({ ...slide, ...button })} />
          </>
        );
      }}
    />
  );
}
