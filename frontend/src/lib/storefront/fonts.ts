// Les trois associations de polices de chaque thème (spec §3.3). Toutes sont
// déclarées sans préchargement : le navigateur ne télécharge que celles que
// la page utilise (ruling R2). Chaque police gère le français et le wolof
// (à é ë ñ ŋ…), vérifié par zayan-notes/outils/verifier_glyphes.py.

import {
  Archivo_Black, Bodoni_Moda, Cormorant_Garamond, DM_Sans, Figtree, Fraunces, Hanken_Grotesk, Jost, Karla,
  Gilda_Display, Gloock, Inter, Instrument_Sans, Lora, Manrope, Marcellus, Mulish, Nunito_Sans, Outfit, Playfair_Display,
  Plus_Jakarta_Sans, Source_Sans_3, Syne, Unbounded, Work_Sans, Young_Serif,
} from 'next/font/google';
import type { FontIndex, ThemeId } from './types';

// next/font exige des options écrites en toutes lettres à chaque appel.
const youngSerif = Young_Serif({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, weight: '400', variable: '--sf-young-serif' });
const figtree = Figtree({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-figtree' });
const lora = Lora({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-lora' });
const karla = Karla({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-karla' });
const fraunces = Fraunces({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-fraunces' });
const nunitoSans = Nunito_Sans({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-nunito-sans' });
const syne = Syne({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-syne' });
const manrope = Manrope({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-manrope' });
const unbounded = Unbounded({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-unbounded' });
const dmSans = DM_Sans({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-dm-sans' });
const archivoBlack = Archivo_Black({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, weight: '400', variable: '--sf-archivo-black' });
const workSans = Work_Sans({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-work-sans' });
const marcellus = Marcellus({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, weight: '400', variable: '--sf-marcellus' });
const jost = Jost({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-jost' });
const cormorant = Cormorant_Garamond({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, weight: ['400', '500', '600', '700'], variable: '--sf-cormorant' });
const mulish = Mulish({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-mulish' });
const bodoniModa = Bodoni_Moda({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-bodoni-moda' });
const hankenGrotesk = Hanken_Grotesk({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-hanken-grotesk' });
const plusJakarta = Plus_Jakarta_Sans({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-plus-jakarta' });
const inter = Inter({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-inter' });
const outfit = Outfit({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-outfit' });
const gloock = Gloock({ weight: '400', subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-gloock' });
const instrumentSans = Instrument_Sans({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-instrument-sans' });
const playfair = Playfair_Display({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-playfair' });
const sourceSans = Source_Sans_3({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-source-sans' });
const gilda = Gilda_Display({ weight: '400', subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--sf-gilda' });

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
  TERANGA: {
    1: { label: 'Plus Jakarta Sans', heading: plusJakarta, body: plusJakarta },
    2: { label: 'Inter', heading: inter, body: inter },
    3: { label: 'Outfit et Inter', heading: outfit, body: inter },
  },
  THIOURAYE: {
    1: { label: 'Gloock et Instrument Sans', heading: gloock, body: instrumentSans },
    2: { label: 'Playfair Display et Source Sans 3', heading: playfair, body: sourceSans },
    3: { label: 'Gilda Display et Figtree', heading: gilda, body: figtree },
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
