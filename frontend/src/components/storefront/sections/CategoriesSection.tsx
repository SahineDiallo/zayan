'use client';
// Catégories en tuiles : rondes (Karité), carrées avec bandeau (Bissap),
// hautes et sobres (Saloum). Chacune mène à la page Boutique filtrée.

import Image from 'next/image';
import type { ReactNode } from 'react';
import { ShopLink } from '@/src/components/boutique/ShopSiteContext';
import Carousel from '@/src/components/ui/Carousel';
import { hasRealImage } from '@/src/lib/utils';
import { MediaImage, SectionHeading, SectionShell, type SectionProps } from '../parts';
import type { ResolvedSettings } from '@/src/lib/storefront/types';

const TILE = {
  KARITE: { media: 'aspect-square rounded-full', label: 'mt-4 text-center font-semibold', grid: 'grid-cols-2 gap-x-6 gap-y-10', lonely: 'w-[calc(50%-0.75rem)]', wide: 'sm:grid-cols-4 sm:gap-x-6 sm:gap-y-10' },
  BISSAP: { media: 'aspect-square', label: 'bg-[var(--brand)] px-4 py-3 font-bold text-[var(--on-brand)]', grid: 'grid-cols-2 gap-4', lonely: 'w-[calc(50%-0.5rem)]', wide: 'sm:grid-cols-4 sm:gap-4' },
  SALOUM: { media: 'aspect-[3/4]', label: 'mt-4 text-center text-sm uppercase tracking-[0.16em]', grid: 'grid-cols-2 gap-6', lonely: 'w-[calc(50%-0.75rem)]', wide: 'sm:grid-cols-4 sm:gap-6' },
} as const;

function List({ few, className, wide, label, children }: { few: boolean; className: string; wide: string; label: string; children: ReactNode }) {
  if (few) return <ul className={className}>{children}</ul>;
  return (
    <Carousel label={label} from="sm" bleed="px-4" size="half" listClassName={wide}>
      {children}
    </Carousel>
  );
}

export default function CategoriesSection({ settings, theme, background, headingId }: SectionProps<ResolvedSettings['categories']>) {
  const tile = TILE[theme];
  // Moins de quatre catégories : tuiles plus serrées, alignées comme le titre,
  // en grille aussi sur téléphone. Au-delà, carrousel sur téléphone.
  const few = settings.items.length < 4;
  return (
    <SectionShell background={background} labelledBy={settings.title ? headingId : undefined}>
      <div className="site-container px-4">
        {settings.title && (
          <SectionHeading id={headingId} theme={theme}>
            {settings.title}
          </SectionHeading>
        )}
        <List few={few} className={`grid ${tile.grid} sm:max-w-3xl sm:grid-cols-3 ${theme !== 'BISSAP' ? 'sm:mx-auto' : ''}`} wide={tile.wide} label={settings.title || 'Catégories'}>
          {settings.items.map((item, index) => {
            // Nombre impair de tuiles sur deux colonnes : la dernière, seule sur
            // sa ligne, est centrée au lieu de rester à gauche.
            const lonely = few && index === settings.items.length - 1 && settings.items.length % 2 === 1;
            const fallback = hasRealImage(item.category.image) ? item.category.image : null;
            return (
              <li
                key={item.category.id}
                className={lonely ? `col-span-2 justify-self-center ${tile.lonely} sm:col-span-1 sm:w-auto sm:justify-self-auto` : undefined}
              >
                <ShopLink
                  href={`/boutique?categories=${encodeURIComponent(item.category.slug)}`}
                  className="group block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
                >
                  <div className={`relative overflow-hidden bg-[var(--surface-alt)] ${tile.media}`}>
                    {item.image ? (
                      <MediaImage image={item.image} sizes="(min-width: 640px) 25vw, 50vw" className="transition duration-500 group-hover:scale-105" />
                    ) : fallback ? (
                      <Image src={fallback} alt="" fill sizes="(min-width: 640px) 25vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105" />
                    ) : (
                      <span aria-hidden className="absolute inset-0 grid place-items-center font-heading text-5xl text-[var(--link)] opacity-70">
                        {item.label.charAt(0)}
                      </span>
                    )}
                  </div>
                  <p className={tile.label}>{item.label}</p>
                </ShopLink>
              </li>
            );
          })}
        </List>
      </div>
    </SectionShell>
  );
}
