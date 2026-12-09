'use client';
// Gammes : les coffrets de la boutique, avec leur prix.

import Image from 'next/image';
import Carousel from '@/src/components/ui/Carousel';
import SiteLink from '../SiteLink';
import { SectionHeading, SectionShell, formatFcfa, type SectionProps } from '../parts';
import { hasRealImage } from '@/src/lib/utils';
import type { ResolvedSettings } from '@/src/lib/storefront/types';

export default function GammesSection({ settings, theme, background, headingId }: SectionProps<ResolvedSettings['gammes']>) {
  return (
    <SectionShell background={background} labelledBy={settings.title ? headingId : undefined}>
      <div className="site-container px-4">
        {settings.title && (
          <SectionHeading id={headingId} theme={theme}>
            {settings.title}
          </SectionHeading>
        )}
        <Carousel label={settings.title || 'Gammes'} from="sm" bleed="px-4" listClassName="sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {settings.gammes.map((gamme) => {
            const promo = gamme.promo_price != null && Number(gamme.promo_price) < Number(gamme.price);
            return (
              <li key={gamme.pkId}>
                <SiteLink
                  link={{ kind: 'gamme', value: gamme.pkId, slug: gamme.slug }}
                  className="group block overflow-hidden rounded-[var(--radius-card)] bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--line)] transition hover:ring-[var(--link)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
                >
                  <div className="relative aspect-[4/3] bg-[var(--surface-alt)]">
                    {hasRealImage(gamme.image) && (
                      <Image src={gamme.image} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" />
                    )}
                  </div>
                  <div className="p-5">
                    <p className="font-heading text-xl">{gamme.name}</p>
                    <p className="mt-2 flex flex-wrap items-baseline gap-2">
                      <span className="font-semibold text-[var(--link)]">{formatFcfa(promo ? gamme.promo_price : gamme.price)}</span>
                      {promo && <span className="text-sm text-[var(--ink-muted)] line-through">{formatFcfa(gamme.price)}</span>}
                    </p>
                  </div>
                </SiteLink>
              </li>
            );
          })}
        </Carousel>
      </div>
    </SectionShell>
  );
}
