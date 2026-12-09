// Séparation entre deux sections de fonds différents, dessinée par le thème
// (spec §3.4) : vague (Karité), biais (Bissap), grande courbe (Saloum) ;
// fondu (Thiouraye) ; aucune en Teranga.
// SVG dans la page, décoratif.

import { BACKGROUND_VAR, type Background, type SeparatorKind } from '@/src/lib/storefront/themes';

const PATHS: Record<Exclude<SeparatorKind, 'none' | 'fade'>, string> = {
  wave: 'M0,36 C180,70 360,70 540,40 C720,10 900,6 1080,30 C1260,54 1350,52 1440,40 L1440,72 L0,72 Z',
  slant: 'M0,72 L1440,0 L1440,72 Z',
  curve: 'M0,72 Q720,-30 1440,72 Z',
};

export default function Separator({
  kind,
  from,
  to,
  heightClass,
}: {
  kind: SeparatorKind;
  from: Background;
  to: Background;
  /** Hauteur, à la place de celle du site (les miniatures en ont besoin d'une plus petite). */
  heightClass?: string;
}) {
  if (kind === 'none') return null;
  if (kind === 'fade') {
    return (
      <div
        aria-hidden
        className={`-my-px ${heightClass ?? 'h-12'}`}
        style={{ background: `linear-gradient(${BACKGROUND_VAR[from]}, ${BACKGROUND_VAR[to]})` }}
      />
    );
  }
  return (
    <div aria-hidden className="relative -my-px leading-[0]" style={{ background: BACKGROUND_VAR[from] }}>
      <svg
        viewBox="0 0 1440 72"
        preserveAspectRatio="none"
        focusable="false"
        className={`block w-full ${heightClass ?? (kind === 'slant' ? 'h-10 md:h-16' : 'h-8 md:h-14')}`}
      >
        <path d={PATHS[kind]} style={{ fill: BACKGROUND_VAR[to] }} />
      </svg>
    </div>
  );
}
