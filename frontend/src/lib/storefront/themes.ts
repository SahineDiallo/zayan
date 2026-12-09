// Ce qui distingue les thèmes au-delà des couleurs : fond de chaque
// type de section, séparation, en-tête, arrondis (spec §3.1 et §3.4).

import type { SectionType, ThemeId } from './types';

export type Background = 'surface' | 'alt' | 'brand';
export type SeparatorKind = 'wave' | 'slant' | 'curve' | 'fade' | 'none';
export type HeaderVariant = 'centered' | 'bar' | 'spaced' | 'app';

export type ThemeMeta = {
  name: string;
  tagline: string;
  description: string;
  separator: SeparatorKind;
  header: HeaderVariant;
  backgrounds: Record<SectionType, Background>;
  /** Arrondis : cartes, boutons, images. */
  radii: { card: string; button: string; media: string };
};

export const THEMES: ThemeId[] = ['KARITE', 'BISSAP', 'SALOUM', 'TERANGA', 'THIOURAYE'];

export const THEME_META: Record<ThemeId, ThemeMeta> = {
  KARITE: {
    name: 'Karité',
    tagline: 'Doux et naturel',
    description: 'Pour les soins, les cheveux, le naturel. Images en arche, vagues, boutons arrondis.',
    separator: 'wave',
    header: 'centered',
    backgrounds: {
      hero: 'surface', categories: 'alt', gammes: 'surface', products: 'surface', category_products: 'alt',
      new_arrivals: 'surface', image_text: 'alt', promo: 'brand', features: 'alt', testimonials: 'surface', faq: 'alt',
    },
    radii: { card: '1.25rem', button: '999px', media: '999px 999px 1.25rem 1.25rem' },
  },
  BISSAP: {
    name: 'Bissap',
    tagline: 'Vif et audacieux',
    description: 'Pour le maquillage, la mode, les jeunes marques. Grands titres, coupes en biais, spirales.',
    separator: 'slant',
    header: 'bar',
    backgrounds: {
      hero: 'brand', categories: 'surface', gammes: 'alt', products: 'surface', category_products: 'surface',
      new_arrivals: 'surface', image_text: 'alt', promo: 'brand', features: 'alt', testimonials: 'surface', faq: 'alt',
    },
    radii: { card: '0', button: '0', media: '0' },
  },
  SALOUM: {
    name: 'Saloum',
    tagline: 'Sobre et raffiné',
    description: 'Pour le parfum, les bijoux, le haut de gamme. Mise en page centrée, grandes courbes.',
    separator: 'curve',
    header: 'spaced',
    backgrounds: {
      hero: 'surface', categories: 'surface', gammes: 'alt', products: 'surface', category_products: 'alt',
      new_arrivals: 'surface', image_text: 'alt', promo: 'brand', features: 'surface', testimonials: 'alt', faq: 'surface',
    },
    radii: { card: '0', button: '0', media: '0' },
  },
  TERANGA: {
    name: 'Teranga',
    tagline: 'Net et pratique',
    description: 'Pour toutes les boutiques. Simple et clair, pensé pour le téléphone comme une application.',
    separator: 'none',
    header: 'app',
    backgrounds: {
      hero: 'surface', categories: 'surface', gammes: 'surface', products: 'surface', category_products: 'surface',
      new_arrivals: 'surface', image_text: 'alt', promo: 'brand', features: 'alt', testimonials: 'surface', faq: 'surface',
    },
    radii: { card: '1rem', button: '0.75rem', media: '1.25rem' },
  },
  THIOURAYE: {
    name: 'Thiouraye',
    tagline: 'Sombre et précieux',
    description: 'Pour le parfum, l’encens, les bijoux, les tenues de soirée. Fond sombre, images encadrées, fondus.',
    separator: 'fade',
    header: 'centered',
    backgrounds: {
      hero: 'surface', categories: 'surface', gammes: 'alt', products: 'surface', category_products: 'alt',
      new_arrivals: 'surface', image_text: 'alt', promo: 'alt', features: 'surface', testimonials: 'alt', faq: 'surface',
    },
    radii: { card: '2px', button: '2px', media: '2px' },
  },
};

export const BACKGROUND_VAR: Record<Background, string> = {
  surface: 'var(--surface)',
  alt: 'var(--surface-alt)',
  brand: 'var(--brand)',
};

/** Texte à utiliser sur chaque fond. */
export const TEXT_ON: Record<Background, string> = {
  surface: 'var(--ink)',
  alt: 'var(--ink)',
  brand: 'var(--on-brand)',
};
