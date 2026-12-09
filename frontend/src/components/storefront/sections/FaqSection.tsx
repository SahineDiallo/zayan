'use client';
// Questions fréquentes : livraison, paiement, retours. Repliées par défaut,
// lisibles au clavier (details/summary natifs).

import { ChevronDown } from 'lucide-react';
import type { ResolvedSettings } from '@/src/lib/storefront/types';
import { SectionHeading, SectionShell, type SectionProps } from '../parts';

export default function FaqSection({ settings, theme, background, headingId }: SectionProps<ResolvedSettings['faq']>) {
  return (
    <SectionShell background={background} labelledBy={settings.title ? headingId : undefined}>
      <div className="site-container px-4">
        {settings.title && (
          <SectionHeading id={headingId} theme={theme}>
            {settings.title}
          </SectionHeading>
        )}
        <div className={`mx-auto max-w-3xl divide-y divide-[var(--line)] border-y border-[var(--line)] ${theme === 'BISSAP' || theme === 'TERANGA' ? 'md:mx-0' : ''}`}>
          {settings.items.map((item, index) => (
            <details key={index} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-5 text-left font-semibold [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
                {item.question}
                <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-[var(--link)] transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="max-w-[65ch] whitespace-pre-line pb-6 leading-relaxed text-[var(--ink-muted)]">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </SectionShell>
  );
}
