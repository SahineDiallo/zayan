// Écran de fin de l'assistant (spec D2 §3.3) : le site en grand, son adresse,
// une spirale prune tracée une fois, et les deux suites possibles.
'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { CockpitButton } from '@/src/components/cockpit/Button';
import SiteMiniature from '@/src/components/onboarding/SiteMiniature';
import Spiral from '@/src/components/onboarding/Spiral';
import { sellsText, type SellsKey } from '@/src/lib/onboarding/sells';
import { appUrl, shopHostLabel, shopLink, ZAYAN_HOME_URL } from '@/src/lib/shopUrl';
import type { ThemeId } from '@/src/lib/storefront/tokens';

type Props = { name: string; slug: string; theme: ThemeId; sells: SellsKey[] };

export default function Done({ name, slug, theme, sells }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <div className="min-h-screen overflow-hidden bg-cockpit-surface font-cockpit-body text-cockpit-on-surface">
      <div className="px-5 pt-5 sm:px-8 lg:px-12 lg:pt-8">
        <Link href={ZAYAN_HOME_URL} className="inline-flex">
          <Image src="/ZAYAAN.png" alt="Zayan" width={153} height={40} className="h-6 w-auto object-contain" priority />
        </Link>
      </div>
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14 lg:px-12 lg:pt-16">
        <div className="relative">
          <Spiral animate className="absolute -left-10 -top-16 h-44 w-44 text-[#9B0762]/25 sm:-left-14 sm:h-56 sm:w-56" />
          <h1 ref={title} tabIndex={-1} className="relative font-cockpit-display text-[2.1rem] font-bold leading-[1.1] outline-none sm:text-[2.6rem]">
            Votre boutique est en ligne
          </h1>
          <p className="relative mt-4 text-cockpit-on-surface-variant">Vos clients peuvent déjà visiter votre site :</p>
          <a
            href={shopLink(slug)}
            target="_blank"
            rel="noreferrer"
            className="relative mt-1 inline-flex max-w-full items-center gap-1.5 break-all text-lg font-semibold text-cockpit-primary-container underline-offset-4 hover:underline"
          >
            {shopHostLabel(slug)}
            <ExternalLink aria-hidden className="h-4 w-4 shrink-0" />
            <span className="sr-only">(nouvel onglet)</span>
          </a>
          <div className="relative mt-8 flex flex-col gap-3 sm:flex-row">
            <CockpitButton asChild size="lg">
              <Link href={appUrl('/vendeur/produits/nouveau')}>Ajouter mon premier produit</Link>
            </CockpitButton>
            <CockpitButton asChild size="lg" variant="secondary">
              <Link href={appUrl('/vendeur')}>Aller au tableau de bord</Link>
            </CockpitButton>
          </div>
        </div>
        <SiteMiniature theme={theme} name={name} slug={slug} text={sellsText(sells)} showAddress={false} className="w-full" />
      </div>
    </div>
  );
}
