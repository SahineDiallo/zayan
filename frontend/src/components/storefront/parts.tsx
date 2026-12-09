'use client';
// Briques communes des sections de l'accueil : cadre de section, titre,
// bouton, image et décor, chacune dans le style de son thème (spec §3.1).

import Image from 'next/image';
import type { ReactNode } from 'react';
import SiteLink from './SiteLink';
import { BACKGROUND_VAR, TEXT_ON, type Background } from '@/src/lib/storefront/themes';
import type { ResolvedImage, ResolvedLink, ThemeId } from '@/src/lib/storefront/types';

export type SectionProps<S> = { settings: S; theme: ThemeId; background: Background; headingId: string; asH1?: boolean };

export function SectionShell({
  background,
  labelledBy,
  className = '',
  children,
}: {
  background: Background;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={`relative overflow-hidden py-16 md:py-24 in-data-[theme=TERANGA]:py-10 md:in-data-[theme=TERANGA]:py-16 ${className}`}
      style={{ background: BACKGROUND_VAR[background], color: TEXT_ON[background] }}
    >
      {children}
    </section>
  );
}

const HEADING: Record<ThemeId, string> = {
  KARITE: 'text-center text-3xl leading-tight md:text-4xl',
  BISSAP: 'text-left text-4xl font-extrabold leading-[0.95] tracking-tight md:text-6xl',
  SALOUM: 'text-center text-2xl tracking-wide md:text-[2.15rem]',
  TERANGA: 'text-left text-2xl font-bold leading-tight tracking-tight md:text-3xl',
  THIOURAYE: 'text-center text-3xl font-normal leading-tight md:text-5xl',
};

export function SectionHeading({
  id,
  theme,
  children,
  action,
}: {
  id: string;
  theme: ThemeId;
  children: ReactNode;
  action?: ReactNode;
}) {
  const centered = theme === 'KARITE' || theme === 'SALOUM' || theme === 'THIOURAYE';
  return (
    <div className={`flex gap-4 ${theme === 'TERANGA' ? 'mb-6 md:mb-8' : 'mb-10 md:mb-14'} ${centered ? 'flex-col items-center' : 'flex-wrap items-end justify-between'}`}>
      <div className={centered ? 'flex flex-col items-center' : ''}>
        <h2 id={id} className={`font-heading text-balance ${HEADING[theme]}`}>
          {children}
        </h2>
        {theme === 'SALOUM' && <span aria-hidden className="mt-4 block h-px w-12 bg-current opacity-40" />}
        {theme === 'THIOURAYE' && <span aria-hidden className="mt-5 block h-px w-10 bg-[var(--link)]" />}
      </div>
      {action}
    </div>
  );
}

const BUTTON: Record<ThemeId, { solid: string; inverted: string }> = {
  KARITE: {
    solid: 'rounded-full bg-[var(--brand)] px-7 py-3 font-semibold text-[var(--on-brand)] hover:opacity-90',
    inverted: 'rounded-full bg-[var(--on-brand)] px-7 py-3 font-semibold text-[var(--brand)] hover:opacity-90',
  },
  BISSAP: {
    solid: 'bg-[var(--brand)] px-6 py-3 font-bold text-[var(--on-brand)] shadow-[4px_4px_0_var(--ink)] hover:translate-x-px hover:translate-y-px hover:shadow-[3px_3px_0_var(--ink)]',
    inverted: 'bg-[var(--on-brand)] px-6 py-3 font-bold text-[var(--brand)] shadow-[4px_4px_0_rgba(0,0,0,0.35)] hover:translate-x-px hover:translate-y-px',
  },
  SALOUM: {
    solid: 'border border-current px-8 py-3 text-sm tracking-[0.08em] hover:bg-[var(--ink)] hover:text-[var(--surface)]',
    inverted: 'border border-current px-8 py-3 text-sm tracking-[0.08em] hover:bg-[var(--on-brand)] hover:text-[var(--brand)]',
  },
  TERANGA: {
    solid: 'rounded-[var(--radius-button)] bg-[var(--brand)] px-6 py-3 font-semibold text-[var(--on-brand)] hover:opacity-90',
    inverted: 'rounded-[var(--radius-button)] bg-[var(--on-brand)] px-6 py-3 font-semibold text-[var(--brand)] hover:opacity-90',
  },
  THIOURAYE: {
    solid: 'rounded-[var(--radius-button)] bg-[var(--brand)] px-8 py-3 text-sm font-semibold tracking-[0.06em] text-[var(--on-brand)] hover:opacity-90',
    inverted: 'rounded-[var(--radius-button)] bg-[var(--on-brand)] px-8 py-3 text-sm font-semibold tracking-[0.06em] text-[var(--brand)] hover:opacity-90',
  },
};

export function ButtonLink({
  link,
  label,
  theme,
  onBrand = false,
}: {
  link: ResolvedLink | null;
  label: string;
  theme: ThemeId;
  onBrand?: boolean;
}) {
  if (!link || !label) return null;
  const style = BUTTON[theme][onBrand ? 'inverted' : 'solid'];
  return (
    <SiteLink
      link={link}
      className={`inline-flex min-h-12 items-center justify-center text-center transition ${style} focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current`}
    >
      {label}
    </SiteLink>
  );
}

/** Image du marchand, dimensions connues : pas de saut de mise en page. */
export function MediaImage({
  image,
  sizes,
  className = '',
  priority = false,
  fallbackAlt = '',
}: {
  image: ResolvedImage;
  sizes: string;
  className?: string;
  priority?: boolean;
  fallbackAlt?: string;
}) {
  return (
    <Image
      src={image.url}
      alt={image.alt || fallbackAlt}
      width={image.width || 1200}
      height={image.height || 800}
      sizes={sizes}
      priority={priority}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

/** Spirale de Bissap : décor seulement. */
export function Spiral({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden focusable="false" className={`pointer-events-none absolute ${className}`}>
      <path
        d="M50 50 a4 4 0 0 1 8 0 a8 8 0 0 1 -16 0 a12 12 0 0 1 24 0 a16 16 0 0 1 -32 0 a20 20 0 0 1 40 0 a24 24 0 0 1 -48 0 a28 28 0 0 1 56 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Aplat avec l'initiale de la boutique, quand une image manque. */
export function Monogram({ text, className = '' }: { text: string; className?: string }) {
  const letter = text.trim().charAt(0).toUpperCase() || 'Z';
  return (
    <div
      aria-hidden
      className={`grid place-items-center bg-[var(--surface-alt)] font-heading text-[var(--link)] ${className}`}
    >
      <span className="text-[min(9rem,30vw)] leading-none opacity-80">{letter}</span>
    </div>
  );
}

export function formatFcfa(value: number | string | null | undefined): string {
  const amount = Number(value ?? 0);
  return `${Math.round(amount).toLocaleString('fr-FR')} FCFA`;
}
