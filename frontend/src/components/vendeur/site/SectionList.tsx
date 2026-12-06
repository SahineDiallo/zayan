'use client';
// Liste des sections de l'accueil : glisser-déposer (poignée) ou flèches
// pour l'ordre, œil pour masquer, corbeille avec confirmation ; un clic
// ouvre les réglages de la section.

import { Reorder, useDragControls } from 'framer-motion';
import { AlertCircle, ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { SECTION_INFO, sectionSummary } from '@/src/lib/storefront/catalog';
import type { Section } from '@/src/lib/storefront/types';
import ConfirmDialog from './ConfirmDialog';

type Props = {
  sections: Section[];
  invalidIds: Set<string>;
  onReorder: (sections: Section[]) => void;
  onMove: (id: string, offset: -1 | 1) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
};

const iconButton =
  'grid h-8 w-8 place-items-center rounded-md text-cockpit-on-surface-variant hover:bg-cockpit-surface-high hover:text-cockpit-on-surface disabled:pointer-events-none disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-cockpit-primary-container';

function Row({
  section, index, count, invalid, onMove, onToggle, onAskDelete, onOpen,
}: {
  section: Section;
  index: number;
  count: number;
  invalid: boolean;
  onMove: Props['onMove'];
  onToggle: Props['onToggle'];
  onAskDelete: (section: Section) => void;
  onOpen: Props['onOpen'];
}) {
  const controls = useDragControls();
  const name = SECTION_INFO[section.type].name;
  return (
    <Reorder.Item
      value={section}
      dragListener={false}
      dragControls={controls}
      className="flex items-center gap-1 rounded-xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest py-1.5 pl-1 pr-1.5"
    >
      <button
        type="button"
        aria-label={`Déplacer la section ${name}`}
        onPointerDown={(event) => controls.start(event)}
        className={`${iconButton} cursor-grab touch-none active:cursor-grabbing`}
      >
        <GripVertical className="h-4 w-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => onOpen(section.id)}
        className={`min-w-0 flex-1 rounded-md px-2 py-1.5 text-left hover:bg-cockpit-surface-low focus-visible:outline-2 focus-visible:outline-cockpit-primary-container ${section.hidden ? 'opacity-50' : ''}`}
      >
        <span className="flex items-center gap-1.5 text-sm font-semibold text-cockpit-on-surface">
          {name}
          {invalid && <AlertCircle className="h-3.5 w-3.5 text-cockpit-error" aria-label="À compléter" />}
        </span>
        <span className="block truncate text-xs text-cockpit-on-surface-variant">
          {section.hidden ? 'Masquée' : sectionSummary(section)}
        </span>
      </button>
      <button type="button" aria-label={`Monter la section ${name}`} disabled={index === 0} onClick={() => onMove(section.id, -1)} className={iconButton}>
        <ArrowUp className="h-4 w-4" aria-hidden />
      </button>
      <button type="button" aria-label={`Descendre la section ${name}`} disabled={index === count - 1} onClick={() => onMove(section.id, 1)} className={iconButton}>
        <ArrowDown className="h-4 w-4" aria-hidden />
      </button>
      <button
        type="button"
        aria-label={`${section.hidden ? 'Afficher' : 'Masquer'} la section ${name}`}
        aria-pressed={section.hidden}
        onClick={() => onToggle(section.id)}
        className={iconButton}
      >
        {section.hidden ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </button>
      <button type="button" aria-label={`Supprimer la section ${name}`} onClick={() => onAskDelete(section)} className={iconButton}>
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    </Reorder.Item>
  );
}

export default function SectionList({ sections, invalidIds, onReorder, onMove, onToggle, onDelete, onOpen }: Props) {
  const [toDelete, setToDelete] = useState<Section | null>(null);
  return (
    <>
      <Reorder.Group axis="y" values={sections} onReorder={onReorder} className="space-y-2">
        {sections.map((section, index) => (
          <Row
            key={section.id}
            section={section}
            index={index}
            count={sections.length}
            invalid={invalidIds.has(section.id)}
            onMove={onMove}
            onToggle={onToggle}
            onAskDelete={setToDelete}
            onOpen={onOpen}
          />
        ))}
      </Reorder.Group>
      <ConfirmDialog
        open={toDelete !== null}
        title={toDelete ? `Supprimer la section « ${SECTION_INFO[toDelete.type].name} » ?` : ''}
        description="Elle disparaît de votre brouillon. Votre site publié ne change qu’au moment où vous publiez."
        confirmLabel="Supprimer"
        cancelLabel="Garder la section"
        onConfirm={() => toDelete && onDelete(toDelete.id)}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
