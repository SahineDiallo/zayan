'use client';
// Avis de clientes, saisis par le marchand : citation, prénom, note.

import type { ReactNode } from 'react';
import { Star } from 'lucide-react';
import Carousel from '@/src/components/ui/Carousel';
import type { ResolvedSettings } from '@/src/lib/storefront/types';
import { SectionHeading, SectionShell, type SectionProps } from '../parts';

const CARD = {
  KARITE: 'rounded-[var(--radius-card)] bg-[var(--surface)] p-7 shadow-[0_1px_0_var(--line)]',
  BISSAP: 'border-2 border-[var(--ink)] bg-[var(--surface)] p-7 shadow-[6px_6px_0_var(--brand)]',
  SALOUM: 'border-t border-[var(--line)] pt-8',
  TERANGA: 'rounded-[var(--radius-card)] bg-[var(--surface)] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.08)] ring-1 ring-[var(--line)]',
  THIOURAYE: 'rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] p-7',
} as const;

/** Un seul avis : centré. Plusieurs : carrousel sur téléphone, grille ensuite. */
function List({ single, label, children }: { single: boolean; label: string; children: ReactNode }) {
  if (single) return <ul className="mx-auto max-w-2xl">{children}</ul>;
  return (
    <Carousel label={label} from="md" bleed="px-4" listClassName="md:grid-cols-2 md:gap-6 lg:grid-cols-3">
      {children}
    </Carousel>
  );
}

function Rating({ value }: { value: number }) {
  return (
    <p className="flex gap-0.5 text-[var(--link)]">
      <span className="sr-only">{`Note : ${value} sur 5`}</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className="h-4 w-4" fill={n <= value ? 'currentColor' : 'none'} strokeWidth={1.5} />
      ))}
    </p>
  );
}

export default function TestimonialsSection({ settings, theme, background, headingId }: SectionProps<ResolvedSettings['testimonials']>) {
  const single = settings.items.length === 1;
  return (
    <SectionShell background={background} labelledBy={settings.title ? headingId : undefined}>
      <div className="site-container px-4">
        {settings.title && (
          <SectionHeading id={headingId} theme={theme}>
            {settings.title}
          </SectionHeading>
        )}
        <List single={single} label={settings.title || 'Avis des clientes'}>
          {settings.items.map((item, index) => (
            <li key={index} className={`${CARD[theme]} ${single ? 'text-center' : ''}`}>
              <figure className={`flex h-full flex-col gap-5 ${single ? 'items-center' : ''}`}>
                <Rating value={item.rating} />
                <blockquote className={`flex-1 leading-relaxed ${single ? 'font-heading text-xl md:text-2xl' : 'text-base'}`}>
                  <p>{`\u00AB\u202F${item.quote}\u202F\u00BB`}</p>
                </blockquote>
                <figcaption className="text-sm font-semibold text-[var(--ink-muted)]">{item.author}</figcaption>
              </figure>
            </li>
          ))}
        </List>
      </div>
    </SectionShell>
  );
}
