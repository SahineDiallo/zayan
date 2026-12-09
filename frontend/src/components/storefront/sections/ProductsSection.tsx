'use client';
// Grilles de produits : choix du marchand, produits d'une catégorie,
// nouveautés. Les cartes sont celles du catalogue de la boutique.

import ShopProductCard from '@/src/components/shop/ShopProductCard';
import { ShopLink } from '@/src/components/boutique/ShopSiteContext';
import type { Product } from '@/src/lib/api';
import type { ResolvedSettings } from '@/src/lib/storefront/types';
import { SectionHeading, SectionShell, type SectionProps } from '../parts';

type Settings = ResolvedSettings['products'] | ResolvedSettings['category_products'] | ResolvedSettings['new_arrivals'];

function seeAllHref(settings: Settings): string | null {
  if ('category' in settings) return `/boutique?categories=${encodeURIComponent(settings.category.slug)}`;
  if ('count' in settings) return '/boutique';
  return null;
}

export default function ProductsSection({ settings, theme, background, headingId }: SectionProps<Settings>) {
  const products: Product[] = settings.products;
  const href = seeAllHref(settings);
  const seeAll = href && (
    <ShopLink
      href={href}
      className="inline-flex min-h-8 items-center text-sm font-semibold text-[var(--link)] underline decoration-1 underline-offset-[6px] hover:decoration-2"
    >
      {'category' in settings ? `Tout voir dans ${settings.category.name}` : 'Voir toute la boutique'}
    </ShopLink>
  );
  return (
    <SectionShell background={background} labelledBy={settings.title ? headingId : undefined}>
      <div className="site-container px-4">
        {settings.title ? (
          <SectionHeading id={headingId} theme={theme} action={seeAll}>
            {settings.title}
          </SectionHeading>
        ) : (
          seeAll && <div className="mb-8 flex justify-end">{seeAll}</div>
        )}
        <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <li key={product.pkId}>
              <ShopProductCard product={product} />
            </li>
          ))}
        </ul>
      </div>
    </SectionShell>
  );
}
