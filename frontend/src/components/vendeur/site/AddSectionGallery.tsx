'use client';
// Galerie « Ajouter une section » : les onze types, chacun avec une
// vignette à la couleur de la boutique et une ligne d'explication.

import type { CSSProperties, ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/src/components/ui/dialog';
import { SECTION_INFO, SECTION_ORDER } from '@/src/lib/storefront/catalog';
import type { SectionType } from '@/src/lib/storefront/types';

const line = (width: string, strong = false) => (
  <span className={`block h-1 rounded-full ${strong ? 'bg-neutral-800' : 'bg-neutral-300'}`} style={{ width }} />
);

function Thumb({ type }: { type: SectionType }) {
  const tile = 'rounded-sm bg-neutral-200';
  const brand: CSSProperties = { background: 'var(--thumb-brand)' };
  const shapes: Record<SectionType, ReactNode> = {
    hero: (
      <div className="grid h-full grid-cols-2 items-center gap-2 p-2.5">
        <div className="space-y-1">{line('90%', true)}{line('70%', true)}{line('60%')}<span className="mt-1.5 block h-2 w-8 rounded-full" style={brand} /></div>
        <span className="h-full rounded-sm opacity-60" style={brand} />
      </div>
    ),
    categories: (
      <div className="flex h-full items-center justify-center gap-1.5 p-2">
        {[0, 1, 2, 3].map((i) => <span key={i} className="aspect-square w-1/5 rounded-full bg-neutral-200" />)}
      </div>
    ),
    gammes: (
      <div className="grid h-full grid-cols-3 gap-1.5 p-2.5">
        {[0, 1, 2].map((i) => <span key={i} className="flex flex-col gap-1"><span className={`${tile} flex-1`} />{line('80%')}<span className="block h-1 w-1/2 rounded-full" style={brand} /></span>)}
      </div>
    ),
    products: (
      <div className="grid h-full grid-cols-4 gap-1 p-2.5">
        {[0, 1, 2, 3].map((i) => <span key={i} className="flex flex-col gap-1"><span className={`${tile} flex-1`} />{line('90%')}</span>)}
      </div>
    ),
    category_products: (
      <div className="flex h-full flex-col gap-1.5 p-2.5">
        {line('40%', true)}
        <div className="grid flex-1 grid-cols-4 gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={tile} />)}</div>
      </div>
    ),
    new_arrivals: (
      <div className="grid h-full grid-cols-4 gap-1 p-2.5">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="relative flex flex-col gap-1">
            <span className={`${tile} flex-1`} />
            <span className="absolute left-0.5 top-0.5 h-1.5 w-3 rounded-sm" style={brand} />
            {line('90%')}
          </span>
        ))}
      </div>
    ),
    image_text: (
      <div className="grid h-full grid-cols-2 items-center gap-2 p-2.5">
        <span className="h-full rounded-sm bg-neutral-300" />
        <div className="space-y-1">{line('80%', true)}{line('95%')}{line('90%')}{line('70%')}</div>
      </div>
    ),
    promo: (
      <div className="flex h-full flex-col items-center justify-center gap-1 p-2.5" style={brand}>
        <span className="block h-1.5 w-1/2 rounded-full bg-white" /><span className="block h-1 w-1/3 rounded-full bg-white/70" />
        <span className="mt-1 block h-2 w-8 rounded-full bg-white" />
      </div>
    ),
    features: (
      <div className="flex h-full items-center justify-around p-2.5">
        {[0, 1, 2].map((i) => <span key={i} className="flex w-1/4 flex-col items-center gap-1"><span className="h-4 w-4 rounded-full opacity-70" style={brand} />{line('100%')}</span>)}
      </div>
    ),
    testimonials: (
      <div className="grid h-full grid-cols-2 gap-1.5 p-2.5">
        {[0, 1].map((i) => (
          <span key={i} className="flex flex-col gap-1 rounded-sm bg-neutral-100 p-1.5">
            <span className="flex gap-0.5">{[0, 1, 2, 3, 4].map((s) => <span key={s} className="h-1 w-1 rounded-full" style={brand} />)}</span>
            {line('95%')}{line('70%')}
          </span>
        ))}
      </div>
    ),
    faq: (
      <div className="flex h-full flex-col justify-center gap-1.5 px-4">
        {[0, 1, 2].map((i) => <span key={i} className="flex items-center justify-between border-b border-neutral-200 pb-1">{line('60%', true)}<span className="h-1 w-1.5" style={brand} /></span>)}
      </div>
    ),
  };
  return <div className="aspect-[16/9] overflow-hidden rounded-lg bg-white ring-1 ring-neutral-200" aria-hidden>{shapes[type]}</div>;
}

export default function AddSectionGallery({
  open,
  brandColor,
  unavailable,
  onAdd,
  onClose,
}: {
  open: boolean;
  brandColor: string;
  unavailable: (type: SectionType) => string | null;
  onAdd: (type: SectionType) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="cockpit flex max-h-[88vh] max-w-3xl flex-col bg-cockpit-surface-lowest font-cockpit-body"
        style={{ '--thumb-brand': brandColor } as CSSProperties}
      >
        <DialogTitle className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Ajouter une section</DialogTitle>
        <DialogDescription className="text-sm text-cockpit-on-surface-variant">
          Elle s’ajoute en bas de la page ; vous pourrez la déplacer ensuite.
        </DialogDescription>
        <ul className="-mx-1 grid gap-3 overflow-y-auto px-1 pb-1 sm:grid-cols-2 lg:grid-cols-3">
          {SECTION_ORDER.map((type) => {
            const reason = unavailable(type);
            return (
              <li key={type}>
                <button
                  type="button"
                  disabled={reason !== null}
                  onClick={() => {
                    onAdd(type);
                    onClose();
                  }}
                  className="flex h-full w-full flex-col gap-2.5 rounded-xl border border-cockpit-outline-variant/40 p-3 text-left transition-colors hover:border-cockpit-primary-container disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-cockpit-outline-variant/40 focus-visible:outline-2 focus-visible:outline-cockpit-primary-container"
                >
                  <Thumb type={type} />
                  <span>
                    <span className="block text-sm font-semibold text-cockpit-on-surface">{SECTION_INFO[type].name}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-cockpit-on-surface-variant">
                      {reason ?? SECTION_INFO[type].description}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
