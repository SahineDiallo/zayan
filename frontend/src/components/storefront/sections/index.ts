// Composant de chaque type de section (spec §4). Les trois grilles de
// produits partagent ProductsSection.

import type { ComponentType } from 'react';
import type { ResolvedSettings, SectionType } from '@/src/lib/storefront/types';
import type { SectionProps } from '../parts';
import CategoriesSection from './CategoriesSection';
import FaqSection from './FaqSection';
import FeaturesSection from './FeaturesSection';
import GammesSection from './GammesSection';
import HeroSection from './HeroSection';
import ImageTextSection from './ImageTextSection';
import ProductsSection from './ProductsSection';
import PromoSection from './PromoSection';
import TestimonialsSection from './TestimonialsSection';

export const SECTION_COMPONENTS: { [K in SectionType]: ComponentType<SectionProps<ResolvedSettings[K]>> } = {
  hero: HeroSection,
  categories: CategoriesSection,
  gammes: GammesSection,
  products: ProductsSection,
  category_products: ProductsSection,
  new_arrivals: ProductsSection,
  image_text: ImageTextSection,
  promo: PromoSection,
  features: FeaturesSection,
  testimonials: TestimonialsSection,
  faq: FaqSection,
};
