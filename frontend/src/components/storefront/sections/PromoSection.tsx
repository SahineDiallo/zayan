'use client';
// Bandeau promotionnel sur la couleur de la marque : une offre, un bouton.

import type { ResolvedSettings } from '@/src/lib/storefront/types';
import { ButtonLink, MediaImage, SectionShell, Spiral, type SectionProps } from '../parts';

const TITLE = {
  KARITE: 'text-3xl leading-tight md:text-5xl',
  BISSAP: 'text-4xl font-extrabold uppercase leading-[0.9] tracking-tight md:text-7xl',
  SALOUM: 'text-3xl tracking-wide md:text-5xl',
  TERANGA: 'text-3xl font-bold leading-tight tracking-tight md:text-4xl',
  THIOURAYE: 'text-4xl leading-tight md:text-6xl',
} as const;

export default function PromoSection({ settings, theme, background, headingId }: SectionProps<ResolvedSettings['promo']>) {
  const onBrand = background === 'brand';
  const muted = onBrand ? 'opacity-85' : 'text-[var(--ink-muted)]';
  const body = (
    <div className={settings.image ? 'text-center md:text-left' : 'mx-auto max-w-2xl text-center'}>
      <h2 id={headingId} className={`font-heading text-balance ${TITLE[theme]}`}>
        {settings.title}
      </h2>
      {settings.text && <p className={`mt-5 text-lg leading-relaxed ${muted}`}>{settings.text}</p>}
      <div className="mt-8">
        <ButtonLink link={settings.button_link} label={settings.button_label} theme={theme} onBrand={onBrand} />
      </div>
    </div>
  );
  return (
    <SectionShell background={background} labelledBy={headingId}>
      {theme === 'BISSAP' && <Spiral className="pointer-events-none absolute -right-10 -top-10 hidden h-56 w-56 opacity-25 md:block" />}
      {theme === 'KARITE' && (
        <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-current opacity-[0.07]" />
      )}
      <div className="site-container relative px-4">
        <div
          className={
            theme === 'SALOUM'
              ? 'border border-current/30 px-6 py-12 md:px-12 md:py-16'
              : theme === 'THIOURAYE'
                ? 'rounded-[var(--radius-card)] border border-[var(--link)]/50 px-6 py-12 md:px-12 md:py-16'
                : ''
          }
        >
          {settings.image ? (
            <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
              {body}
              <div className="relative aspect-[4/3] overflow-hidden [border-radius:var(--radius-card)]">
                <MediaImage image={settings.image} sizes="(min-width: 768px) 50vw, 100vw" fallbackAlt={settings.title} />
              </div>
            </div>
          ) : (
            body
          )}
        </div>
      </div>
    </SectionShell>
  );
}
