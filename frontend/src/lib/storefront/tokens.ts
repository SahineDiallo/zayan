// Couleurs d'un site de boutique, calculées à partir de la seule couleur de
// marque choisie par le marchand (spec §3.2). Contraste selon WCAG 2.1 : le
// texte reste lisible quelle que soit la couleur choisie.
//
// Fonctions pures, sans import : testées par `npm run test:storefront`.

export type ThemeId = 'KARITE' | 'BISSAP' | 'SALOUM' | 'TERANGA' | 'THIOURAYE';

export type ThemeTokens = {
  /** Fond des boutons, de la barre d'annonce et des blocs pleins. */
  brand: string;
  /** Texte posé sur `brand`. */
  onBrand: string;
  surface: string;
  surfaceAlt: string;
  /** Texte courant. */
  ink: string;
  /** Texte secondaire (descriptions, légendes). */
  muted: string;
  /** Liens et prix mis en avant. */
  link: string;
  /** Filets et bordures, décoratifs. */
  line: string;
  /** Texte d'erreur et d'alerte (le rouge des promotions, ajusté au fond). */
  danger: string;
  /** Vrai quand la couleur a dû être ajustée pour les liens (assombrie, ou éclaircie en Thiouraye). */
  linkAdjusted: boolean;
};

export const DEFAULT_BRAND_COLOR = '#9B0762';
const WHITE = '#FFFFFF';
const BLACK = '#000000';
const HEX = /^#[0-9A-Fa-f]{6}$/;
const TERANGA_ALT = '#F5F5F6';
const TERANGA_INK = '#18181B';
/** Rouge des promotions (--color-discount de globals.css). */
const DISCOUNT = '#DE1010';

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex(rgb: number[]): string {
  return `#${rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `a` mêlée à une part `t` de `b` (0 : `a` seule, 1 : `b` seule). */
export function mix(a: string, b: string, t: number): string {
  const ca = channels(a);
  const cb = channels(b);
  return toHex(ca.map((c, i) => c + (cb[i] - c) * t));
}

/** Assombrit `color` (ou l'éclaircit, vers `toward` blanc) par pas de 5 %
 * jusqu'à atteindre `ratio` sur chaque fond. */
function darkenUntil(color: string, backgrounds: string[], ratio: number, toward = BLACK): string {
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const candidate = mix(color, toward, t);
    if (backgrounds.every((bg) => contrastRatio(candidate, bg) >= ratio)) return candidate;
  }
  return toward;
}

/** Thiouraye : fonds sombres teintés de la couleur, texte et liens éclaircis. */
function darkTokens(brandInput: string): ThemeTokens {
  const surface = mix(brandInput, BLACK, 0.92);
  const surfaceAlt = mix(brandInput, BLACK, 0.86);
  const backgrounds = [surface, surfaceAlt];
  const ink = darkenUntil(mix(brandInput, WHITE, 0.92), backgrounds, 7, WHITE);
  const link = darkenUntil(brandInput, backgrounds, 4.5, WHITE);
  // Bouton invisible sur le fond sombre : il prend la couleur des liens.
  const brand = contrastRatio(brandInput, surface) >= 3 ? brandInput : link;
  const onBrand = contrastRatio(WHITE, brand) >= contrastRatio(surface, brand) ? WHITE : surface;
  return {
    brand,
    onBrand: contrastRatio(onBrand, brand) >= 4.5 ? onBrand : bestTextOn(brand, surface),
    surface,
    surfaceAlt,
    ink,
    muted: darkenUntil(mix(ink, surface, 0.35), backgrounds, 4.5, WHITE),
    link,
    line: mix(ink, surface, 0.8),
    danger: darkenUntil(DISCOUNT, backgrounds, 4.5, WHITE),
    linkAdjusted: link !== brandInput,
  };
}

function bestTextOn(background: string, dark: string): string {
  const options = [WHITE, dark, BLACK];
  return options.find((c) => contrastRatio(c, background) >= 4.5 && (c !== BLACK || contrastRatio(WHITE, background) < 4.5))
    ?? (contrastRatio(BLACK, background) >= contrastRatio(WHITE, background) ? BLACK : WHITE);
}

export function themeTokens(theme: ThemeId, brandColor: string): ThemeTokens {
  const brandInput = HEX.test(brandColor) ? brandColor.toUpperCase() : DEFAULT_BRAND_COLOR;
  if (theme === 'THIOURAYE') return darkTokens(brandInput);
  const surface = theme === 'KARITE' ? mix(brandInput, WHITE, 0.94) : WHITE;
  // Teranga : fonds neutres, à peine teintés ; la couleur de la marque ne
  // sert qu'aux boutons, aux liens et à l'onglet actif.
  const teranga = theme === 'TERANGA';
  const surfaceAlt = teranga ? mix(TERANGA_ALT, brandInput, 0.03) : mix(brandInput, WHITE, 0.88);
  const ink = darkenUntil(teranga ? TERANGA_INK : mix(brandInput, BLACK, 0.85), [surface, surfaceAlt], 7);
  const link = darkenUntil(brandInput, [surface, surfaceAlt], 4.5);
  // Une couleur presque identique au fond ferait des boutons invisibles : on
  // prend alors la version assombrie des liens.
  const brand = contrastRatio(brandInput, surface) >= 1.25 ? brandInput : link;
  const onBrand = contrastRatio(WHITE, brand) >= contrastRatio(ink, brand) ? WHITE : ink;
  const muted = darkenUntil(mix(ink, surface, 0.35), [surface, surfaceAlt], 4.5);
  return {
    brand,
    onBrand: contrastRatio(onBrand, brand) >= 4.5 ? onBrand : bestTextOn(brand, ink),
    surface,
    surfaceAlt,
    ink,
    muted,
    link,
    line: mix(ink, surface, 0.85),
    danger: darkenUntil(DISCOUNT, [surface, surfaceAlt], 4.5),
    linkAdjusted: link !== brandInput,
  };
}

/** Variables CSS posées sur la racine du site. */
export function tokensToStyle(tokens: ThemeTokens): Record<string, string> {
  return {
    '--brand': tokens.brand,
    '--on-brand': tokens.onBrand,
    '--surface': tokens.surface,
    '--surface-alt': tokens.surfaceAlt,
    '--ink': tokens.ink,
    '--ink-muted': tokens.muted,
    '--link': tokens.link,
    '--line': tokens.line,
    '--danger': tokens.danger,
  };
}
