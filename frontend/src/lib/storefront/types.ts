// Le document de l'accueil d'une boutique et sa version résolue, miroir de
// storefront/document.py, storefront/sections.py et storefront/resolve.py.

import type { Product } from '@/src/lib/api';
import type { PublicGamme } from '@/src/hooks/useGammes';
import type { ThemeId } from './tokens';

export type { ThemeId };
export type FontIndex = 1 | 2 | 3;

export type PagePath = '/' | '/boutique' | '/a-propos' | '/contact';
export type LinkKind = 'page' | 'product' | 'category' | 'gamme' | 'whatsapp' | 'url';
export type SiteLink = { kind: LinkKind; value: string };
export type ImageRef = { id: string; alt: string };

export const FEATURE_ICONS = [
  'livraison', 'paiement', 'echange', 'conseil', 'whatsapp', 'naturel',
  'fait_main', 'cadeau', 'securite', 'rapidite', 'qualite', 'coeur',
] as const;
export type FeatureIcon = (typeof FEATURE_ICONS)[number];
export type ProductCount = 4 | 8 | 12;

type Button = { button_label: string; button_link: SiteLink | null };

export type HeroSlide = Button & { image: ImageRef | null; title: string; text: string };

export type SectionSettings = {
  hero: { slides: HeroSlide[] };
  categories: { title: string; items: { category: string; image: ImageRef | null; label: string }[] };
  gammes: { title: string; gammes: string[] };
  products: { title: string; products: string[] };
  category_products: { title: string; category: string; count: ProductCount };
  new_arrivals: { title: string; count: ProductCount };
  image_text: Button & { image: ImageRef; image_position: 'left' | 'right'; title: string; text: string };
  promo: Button & { image: ImageRef | null; title: string; text: string };
  features: { title: string; items: { icon: FeatureIcon; title: string; text: string }[] };
  testimonials: { title: string; items: { author: string; quote: string; rating: number }[] };
  faq: { title: string; items: { question: string; answer: string }[] };
};

export type SectionType = keyof SectionSettings;

export type Section<T extends SectionType = SectionType> = {
  [K in T]: { id: string; type: K; hidden: boolean; settings: SectionSettings[K] };
}[T];

export type SiteSettings = {
  announcement: { enabled: boolean; text: string; link: SiteLink | null };
  menu: { label: string; link: SiteLink }[];
  footer: { text: string; instagram: string; tiktok: string; facebook: string };
};

export type StorefrontDocument = {
  schema: 1;
  theme: ThemeId;
  brand_color: string;
  fonts: FontIndex;
  site: SiteSettings;
  sections: Section[];
};

// --- Version résolue (aperçu et site public) ---------------------------------

export type ResolvedLink = SiteLink & { slug?: string };
export type ResolvedImage = { id: string; url: string; width: number; height: number; alt: string };
export type ResolvedCategory = { id: string; name: string; slug: string; image: string | null };
type ResolvedButton = { button_label: string; button_link: ResolvedLink | null };

export type ResolvedSettings = {
  hero: { slides: (ResolvedButton & { image: ResolvedImage | null; title: string; text: string })[] };
  categories: { title: string; items: { category: ResolvedCategory; image: ResolvedImage | null; label: string }[] };
  gammes: { title: string; gammes: PublicGamme[] };
  products: { title: string; products: Product[] };
  category_products: { title: string; category: ResolvedCategory; count: ProductCount; products: Product[] };
  new_arrivals: { title: string; count: ProductCount; products: Product[] };
  image_text: ResolvedButton & { image: ResolvedImage; image_position: 'left' | 'right'; title: string; text: string };
  promo: ResolvedButton & { image: ResolvedImage | null; title: string; text: string };
  features: SectionSettings['features'];
  testimonials: SectionSettings['testimonials'];
  faq: SectionSettings['faq'];
};

export type ResolvedSection<T extends SectionType = SectionType> = {
  [K in T]: { id: string; type: K; settings: ResolvedSettings[K] };
}[T];

export type ResolvedPage = {
  theme: ThemeId;
  brand_color: string;
  fonts: FontIndex;
  site: {
    announcement: { enabled: boolean; text: string; link: ResolvedLink | null };
    menu: { label: string; link: ResolvedLink }[];
    footer: SiteSettings['footer'];
  };
  sections: ResolvedSection[];
};
