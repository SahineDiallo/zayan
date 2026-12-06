'use client';
// Réglages d'une section, ouverts depuis la liste ou l'aperçu.

import { ArrowLeft } from 'lucide-react';
import type { ComponentType } from 'react';
import { SECTION_INFO } from '@/src/lib/storefront/catalog';
import type { Section, SectionSettings, SectionType } from '@/src/lib/storefront/types';
import CategoriesForm from './forms/CategoriesForm';
import CategoryProductsForm from './forms/CategoryProductsForm';
import FaqForm from './forms/FaqForm';
import FeaturesForm from './forms/FeaturesForm';
import GammesForm from './forms/GammesForm';
import HeroForm from './forms/HeroForm';
import ImageTextForm from './forms/ImageTextForm';
import NewArrivalsForm from './forms/NewArrivalsForm';
import ProductsForm from './forms/ProductsForm';
import PromoForm from './forms/PromoForm';
import type { FormProps } from './forms/shared';
import TestimonialsForm from './forms/TestimonialsForm';

const FORMS: { [K in SectionType]: ComponentType<FormProps<SectionSettings[K]>> } = {
  hero: HeroForm,
  categories: CategoriesForm,
  gammes: GammesForm,
  products: ProductsForm,
  category_products: CategoryProductsForm,
  new_arrivals: NewArrivalsForm,
  image_text: ImageTextForm,
  promo: PromoForm,
  features: FeaturesForm,
  testimonials: TestimonialsForm,
  faq: FaqForm,
};

export type SectionFormProps = {
  section: Section;
  index: number;
  errors: Record<string, string>;
  onChange: (section: Section) => void;
  onBack: () => void;
};

export default function SectionForm({ section, index, errors, onChange, onBack }: SectionFormProps) {
  const info = SECTION_INFO[section.type];
  const Form = FORMS[section.type] as ComponentType<FormProps<typeof section.settings>>;
  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Retour
      </button>
      <h2 className="font-cockpit-display text-base font-bold text-cockpit-on-surface">{info.name}</h2>
      <p className="mb-5 mt-1 text-sm text-cockpit-on-surface-variant">{info.description}</p>
      {section.hidden && (
        <p className="mb-4 rounded-lg bg-cockpit-surface-low px-3 py-2 text-xs text-cockpit-on-surface-variant">
          Cette section est masquée : elle n’apparaît pas sur votre site.
        </p>
      )}
      <Form
        settings={section.settings}
        onChange={(settings) => onChange({ ...section, settings } as Section)}
        error={(path) => errors[`sections[${index}].settings.${path}`]}
      />
    </div>
  );
}
