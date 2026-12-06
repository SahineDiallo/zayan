// Les trois associations de polices de chaque thème (spec §3.3). Toutes sont
// déclarées sans préchargement : le navigateur ne télécharge que celles que
// la page utilise (ruling R2). Chaque police gère le français et le wolof
// (à é ë ñ ŋ…), vérifié par zayan-notes/outils/verifier_glyphes.py.

import {
  Archivo_Black, Bodoni_Moda, Cormorant_Garamond, DM_Sans, Figtree, Fraunces, Hanken_Grotesk, Jost, Karla,
  Lora, Manrope, Marcellus, Mulish, Nunito_Sans, Syne, Unbounded, Work_Sans, Young_Serif,
} from 'next/font/google';
import type { FontIndex, ThemeId } from './types';

const base = { subsets: ['latin', 'latin-ext'] as ('latin' | 'latin-ext')[], display: 'swap' as const, preload: false };

const youngSerif = Young_Serif({ ...base, weight: '400', variable: '--sf-young-serif' });
const figtree = Figtree({ ...base, variable: '--sf-figtree' });
const lora = Lora({ ...base, variable: '--sf-lora' });
const karla = Karla({ ...base, variable: '--sf-karla' });
const fraunces = Fraunces({ ...base, variable: '--sf-fraunces' });
const nunitoSans = Nunito_Sans({ ...base, variable: '--sf-nunito-sans' });
const syne = Syne({ ...base, variable: '--sf-syne' });
const manrope = Manrope({ ...base, variable: '--sf-manrope' });
const unbounded = Unbounded({ ...base, variable: '--sf-unbounded' });
const dmSans = DM_Sans({ ...base, variable: '--sf-dm-sans' });
const archivoBlack = Archivo_Black({ ...base, weight: '400', variable: '--sf-archivo-black' });
const workSans = Work_Sans({ ...base, variable: '--sf-work-sans' });
const marcellus = Marcellus({ ...base, weight: '400', variable: '--sf-marcellus' });
const jost = Jost({ ...base, variable: '--sf-jost' });
const cormorant = Cormorant_Garamond({ ...base, weight: ['400', '500', '600', '700'], variable: '--sf-cormorant' });
const mulish = Mulish({ ...base, variable: '--sf-mulish' });
const bodoniModa = Bodoni_Moda({ ...base, variable: '--sf-bodoni-moda' });
const hankenGrotesk = Hanken_Grotesk({ ...base, variable: '--sf-hanken-grotesk' });

type Font = { variable: string; style: { fontFamily: string } };
type Pair = { label: string; heading: Font; body: Font };

export const FONT_PAIRS: Record<ThemeId, Record<FontIndex, Pair>> = {
  KARITE: {
    1: { label: 'Young Serif et Figtree', heading: youngSerif, body: figtree },
    2: { label: 'Lora et Karla', heading: lora, body: karla },
    3: { label: 'Fraunces et Nunito Sans', heading: fraunces, body: nunitoSans },
  },
  BISSAP: {
    1: { label: 'Syne et Manrope', heading: syne, body: manrope },
    2: { label: 'Unbounded et DM Sans', heading: unbounded, body: dmSans },
    3: { label: 'Archivo Black et Work Sans', heading: archivoBlack, body: workSans },
  },
  SALOUM: {
    1: { label: 'Marcellus et Jost', heading: marcellus, body: jost },
    2: { label: 'Cormorant Garamond et Mulish', heading: cormorant, body: mulish },
    3: { label: 'Bodoni Moda et Hanken Grotesk', heading: bodoniModa, body: hankenGrotesk },
  },
};

export function fontPair(theme: ThemeId, index: FontIndex): Pair {
  return FONT_PAIRS[theme][index] ?? FONT_PAIRS[theme][1];
}

/** Classes et variables à poser sur la racine du site : `--font-heading` et `--font-body`. */
export function fontPairStyle(theme: ThemeId, index: FontIndex): { className: string; style: Record<string, string> } {
  const pair = fontPair(theme, index);
  return {
    className: `${pair.heading.variable} ${pair.body.variable}`,
    style: {
      '--font-heading': pair.heading.style.fontFamily,
      '--font-body': pair.body.style.fontFamily,
    },
  };
}
