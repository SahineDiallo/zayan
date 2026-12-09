'use client';
// Atouts de la boutique : 2 à 4 engagements avec leur pictogramme.

import type { ResolvedSettings } from '@/src/lib/storefront/types';
import { FEATURE_ICON } from '../icons';
import { SectionHeading, SectionShell, type SectionProps } from '../parts';

const ICON = {
  KARITE: 'h-14 w-14 rounded-full bg-[var(--surface)] text-[var(--link)]',
  BISSAP: 'h-14 w-14 bg-[var(--brand)] text-[var(--on-brand)] shadow-[4px_4px_0_var(--ink)]',
  SALOUM: 'h-12 w-12 text-[var(--link)]',
  TERANGA: 'h-12 w-12 rounded-[var(--radius-button)] bg-[var(--surface)] text-[var(--link)]',
  THIOURAYE: 'h-12 w-12 rounded-full border border-[var(--link)]/60 text-[var(--link)]',
} as const;

const COLUMNS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' };

export default function FeaturesSection({ settings, theme, background, headingId }: SectionProps<ResolvedSettings['features']>) {
  const centered = theme === 'KARITE' || theme === 'SALOUM' || theme === 'THIOURAYE';
  return (
    <SectionShell background={background} labelledBy={settings.title ? headingId : undefined}>
      <div className="site-container px-4">
        {settings.title && (
          <SectionHeading id={headingId} theme={theme}>
            {settings.title}
          </SectionHeading>
        )}
        <ul className={`grid gap-10 ${COLUMNS[settings.items.length] ?? 'sm:grid-cols-2'}`}>
          {settings.items.map((item, index) => {
            const { icon: Icon } = FEATURE_ICON[item.icon] ?? FEATURE_ICON.coeur;
            return (
              <li key={index} className={centered ? 'flex flex-col items-center text-center' : ''}>
                <span className={`grid place-items-center ${ICON[theme]}`}>
                  <Icon aria-hidden className="h-6 w-6" strokeWidth={theme === 'SALOUM' ? 1.25 : 1.75} />
                </span>
                <h3 className={`mt-5 font-heading text-lg ${theme === 'BISSAP' ? 'font-bold' : theme === 'TERANGA' ? 'font-semibold' : ''}`}>{item.title}</h3>
                {item.text && <p className="mt-2 max-w-[34ch] text-sm leading-relaxed text-[var(--ink-muted)]">{item.text}</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </SectionShell>
  );
}
