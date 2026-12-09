// Miniature du site d'une boutique (spec D2 §3.1) : en-tête, bannière,
// séparation et tuiles dessinées par le thème choisi, avec la couleur prune
// de Zayan. Les tailles sont en em, calculées sur la largeur de la miniature
// (unités cqw), pour qu'elle reste nette à toutes les tailles.
// Purement visuelle : un résumé en texte la remplace pour les lecteurs d'écran.

import type { CSSProperties } from 'react';
import ThemeRoot from '@/src/components/storefront/ThemeRoot';
import Separator from '@/src/components/storefront/Separator';
import { Spiral } from '@/src/components/storefront/parts';
import { BACKGROUND_VAR, THEME_META } from '@/src/lib/storefront/themes';
import { DEFAULT_BRAND_COLOR, type ThemeId } from '@/src/lib/storefront/tokens';
import { shopHostLabel } from '@/src/lib/shopUrl';

type Props = {
  theme: ThemeId;
  name: string;
  slug: string;
  text: string;
  className?: string;
  /** Adresse sous la miniature (l'éventail n'en montre pas : elles se chevauchent). */
  showAddress?: boolean;
};

const NAV = (
  <span className="flex gap-[0.5em]">
    {[0, 1, 2].map((i) => (
      <span key={i} className="block h-[0.18em] w-[1.6em] rounded-full bg-current opacity-50" />
    ))}
  </span>
);

function Header({ theme, name }: { theme: ThemeId; name: string }) {
  if (theme === 'TERANGA') {
    return (
      <div className="flex items-center justify-between border-b border-[var(--line)] px-[1.4em] py-[0.8em] text-[var(--ink)]">
        <span className="font-heading text-[1.15em] font-bold">{name}</span>
        {NAV}
      </div>
    );
  }
  if (theme === 'BISSAP') {
    return (
      <div className="flex items-center justify-between bg-[var(--brand)] px-[1.4em] py-[0.9em] text-[var(--on-brand)]">
        <span className="font-heading text-[1.15em] font-bold uppercase tracking-wide">{name}</span>
        {NAV}
      </div>
    );
  }
  if (theme === 'SALOUM') {
    return (
      <div className="flex items-center justify-between border-b border-[var(--line)] px-[1.4em] py-[1em] text-[var(--ink)]">
        {NAV}
        <span className="font-heading text-[1em] uppercase tracking-[0.3em]">{name}</span>
        <span className="block h-[0.9em] w-[0.9em] rounded-full border border-current opacity-60" />
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-[0.5em] px-[1.4em] pb-[0.6em] pt-[1em] text-[var(--ink)]">
      <span className="font-heading text-[1.3em]">{name}</span>
      {NAV}
    </div>
  );
}

function Hero({ theme, name, text }: { theme: ThemeId; name: string; text: string }) {
  const button = 'mt-[1em] inline-block px-[1.2em] py-[0.5em] text-[0.75em] font-semibold';
  if (theme === 'BISSAP') {
    return (
      <div className="relative overflow-hidden px-[1.4em] pb-[1.6em] pt-[1.4em] text-[var(--on-brand)]">
        <Spiral className="-right-[2em] -top-[1.5em] w-[11em] opacity-30" />
        <p className="relative max-w-[70%] font-heading text-[2.3em] font-extrabold uppercase leading-[0.95]">{name}</p>
        <p className="relative mt-[0.8em] max-w-[60%] text-[0.8em] opacity-90">{text}</p>
        <span className={`${button} relative bg-[var(--surface)] text-[var(--ink)]`}>Voir la boutique</span>
      </div>
    );
  }
  if (theme === 'THIOURAYE') {
    return (
      <div
        className="px-[1.6em] pb-[1.4em] pt-[4.5em] text-center text-white"
        style={{
          background:
            'linear-gradient(to top, rgba(0,0,0,0.8), rgba(0,0,0,0.15)), linear-gradient(160deg, color-mix(in srgb, var(--brand) 55%, var(--surface-alt)), var(--surface-alt))',
        }}
      >
        <p className="font-heading text-[2em] leading-[1.05]">{name}</p>
        <p className="mx-auto mt-[0.6em] max-w-[80%] text-[0.8em] opacity-85">{text}</p>
        <span className={`${button} rounded-[2px] bg-[var(--brand)] text-[var(--on-brand)]`}>Voir la boutique</span>
      </div>
    );
  }
  if (theme === 'TERANGA') {
    return (
      <div className="px-[1.4em] pb-[1.2em] pt-[1em] text-[var(--ink)]">
        <div className="grid grid-cols-[1.2fr_1fr] overflow-hidden rounded-[1.2em] bg-[var(--surface-alt)]">
          <div className="p-[1.2em]">
            <p className="font-heading text-[1.7em] font-bold leading-[1.05]">{name}</p>
            <p className="mt-[0.6em] text-[0.8em] text-[var(--ink-muted)]">{text}</p>
            <span className={`${button} rounded-[0.6em] bg-[var(--brand)] text-[var(--on-brand)]`}>Voir la boutique</span>
          </div>
          <div style={{ background: 'linear-gradient(160deg, var(--surface-alt), color-mix(in srgb, var(--brand) 30%, var(--surface-alt)))' }} />
        </div>
      </div>
    );
  }
  if (theme === 'SALOUM') {
    return (
      <div className="flex flex-col items-center px-[2em] pb-[1.6em] pt-[1.8em] text-center text-[var(--ink)]">
        <span className="block h-px w-[3em] bg-current opacity-40" />
        <p className="mt-[0.9em] font-heading text-[2em] leading-[1.05]">{name}</p>
        <p className="mt-[0.7em] max-w-[80%] text-[0.8em] text-[var(--ink-muted)]">{text}</p>
        <span className={`${button} border border-current`}>Voir la boutique</span>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[1.2fr_1fr] items-center gap-[1.2em] px-[1.4em] pb-[1.4em] pt-[0.8em] text-[var(--ink)]">
      <div>
        <p className="font-heading text-[1.9em] leading-[1.05]">{name}</p>
        <p className="mt-[0.7em] text-[0.8em] text-[var(--ink-muted)]">{text}</p>
        <span className={`${button} rounded-full bg-[var(--brand)] text-[var(--on-brand)]`}>Voir la boutique</span>
      </div>
      <div
        className="aspect-[4/5] rounded-[var(--radius-media)]"
        style={{ background: 'linear-gradient(160deg, var(--surface-alt), color-mix(in srgb, var(--brand) 30%, var(--surface-alt)))' }}
      />
    </div>
  );
}

export default function SiteMiniature({ theme, name, slug, text, className = '', showAddress = true }: Props) {
  const meta = THEME_META[theme];
  const heroBackground = meta.backgrounds.hero;
  const host = shopHostLabel(slug);
  const tile: CSSProperties = { background: 'color-mix(in srgb, var(--brand) 14%, var(--surface-alt))' };
  return (
    <div className={className}>
      <p className="sr-only">
        Aperçu du site {name}, thème {meta.name}, à l’adresse {host}.
      </p>
      <div aria-hidden className="@container overflow-hidden rounded-[0.75rem] bg-white shadow-[0_18px_40px_-18px_rgba(40,0,25,0.55)] ring-1 ring-black/10">
        <ThemeRoot
          page={{ theme, brand_color: DEFAULT_BRAND_COLOR, fonts: 1 }}
          className="pointer-events-none aspect-[5/4] select-none overflow-hidden text-[2.5cqw] leading-snug"
        >
          <div style={{ background: BACKGROUND_VAR[heroBackground] }}>
            <Header theme={theme} name={name} />
            <Hero theme={theme} name={name} text={text} />
          </div>
          <Separator kind={meta.separator} from={heroBackground} to="alt" heightClass="h-[2.2em]" />
          <div className="grid grid-cols-4 gap-[0.8em] bg-[var(--surface-alt)] px-[1.4em] pb-[1.4em] pt-[0.6em]">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="rounded-[var(--radius-card)] bg-[var(--surface)] p-[0.4em]">
                <div className="aspect-square rounded-[var(--radius-media)]" style={tile} />
                <span className="mt-[0.5em] block h-[0.3em] w-4/5 rounded-full bg-[var(--ink)] opacity-40" />
                <span className="mt-[0.35em] block h-[0.3em] w-2/5 rounded-full bg-[var(--link)]" />
              </div>
            ))}
          </div>
        </ThemeRoot>
      </div>
      {showAddress && (
        <p aria-hidden className="mt-2 truncate text-center text-xs opacity-80">
          {host}
        </p>
      )}
    </div>
  );
}
