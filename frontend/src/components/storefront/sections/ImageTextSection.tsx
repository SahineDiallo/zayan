'use client';
// Image et texte côte à côte : l'histoire de la boutique, un savoir-faire.

import type { ResolvedSettings } from '@/src/lib/storefront/types';
import { ButtonLink, MediaImage, SectionShell, Spiral, type SectionProps } from '../parts';

const MEDIA = {
  KARITE: 'aspect-[4/5] [border-radius:var(--radius-media)]',
  BISSAP: 'aspect-square shadow-[14px_14px_0_var(--brand)]',
  SALOUM: 'aspect-[4/5]',
  TERANGA: 'aspect-[4/3] [border-radius:var(--radius-media)]',
  THIOURAYE: 'aspect-[4/5] [border-radius:var(--radius-media)] outline outline-1 outline-offset-8 outline-[var(--link)]/60',
} as const;

const TITLE = {
  KARITE: 'text-3xl leading-tight md:text-4xl',
  BISSAP: 'text-4xl font-extrabold leading-[0.95] tracking-tight md:text-5xl',
  SALOUM: 'text-2xl tracking-wide md:text-[2.15rem]',
  TERANGA: 'text-2xl font-bold leading-tight tracking-tight md:text-3xl',
  THIOURAYE: 'text-3xl leading-tight md:text-5xl',
} as const;

export default function ImageTextSection({ settings, theme, background, headingId }: SectionProps<ResolvedSettings['image_text']>) {
  const imageRight = settings.image_position === 'right';
  return (
    <SectionShell background={background} labelledBy={settings.title ? headingId : undefined}>
      <div className="site-container grid items-center gap-10 px-4 md:grid-cols-2 md:gap-16">
        <div className={`relative ${imageRight ? 'md:order-2' : ''}`}>
          {theme === 'BISSAP' && <Spiral className="absolute -left-6 -top-8 hidden h-24 w-24 text-[var(--link)] md:block" />}
          <div className={`relative overflow-hidden ${MEDIA[theme]}`}>
            <MediaImage image={settings.image} sizes="(min-width: 768px) 50vw, 100vw" fallbackAlt={settings.title} />
          </div>
        </div>
        <div className={theme === 'SALOUM' ? 'md:px-6' : ''}>
          {settings.title && (
            <h2 id={headingId} className={`font-heading text-balance ${TITLE[theme]}`}>
              {settings.title}
            </h2>
          )}
          {theme === 'SALOUM' && settings.title && <span aria-hidden className="mt-5 block h-px w-12 bg-current opacity-40" />}
          {theme === 'THIOURAYE' && settings.title && <span aria-hidden className="mt-5 block h-px w-10 bg-[var(--link)]" />}
          {settings.text && (
            <p className="mt-6 max-w-[60ch] whitespace-pre-line text-base leading-relaxed text-[var(--ink-muted)] md:text-lg">
              {settings.text}
            </p>
          )}
          {settings.button_link && (
            <div className="mt-8">
              <ButtonLink link={settings.button_link} label={settings.button_label} theme={theme} />
            </div>
          )}
        </div>
      </div>
    </SectionShell>
  );
}
