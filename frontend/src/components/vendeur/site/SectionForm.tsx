'use client';
// Réglages d'une section, ouverts depuis la liste ou l'aperçu.

import { ArrowLeft } from 'lucide-react';
import { SECTION_INFO } from '@/src/lib/storefront/catalog';
import type { Section } from '@/src/lib/storefront/types';

export type SectionFormProps = {
  section: Section;
  index: number;
  errors: Record<string, string>;
  onChange: (section: Section) => void;
  onBack: () => void;
};

export default function SectionForm({ section, onBack }: SectionFormProps) {
  const info = SECTION_INFO[section.type];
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
      <p className="mt-1 text-sm text-cockpit-on-surface-variant">{info.description}</p>
    </div>
  );
}
