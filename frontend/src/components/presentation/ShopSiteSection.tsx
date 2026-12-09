// Le site de la boutique : trois boutiques de démonstration, une par thème
// (les vraies miniatures de l'assistant /devenir-vendeur), puis l'éditeur
// « Mon site » d'une boutique de démonstration, à côté de l'adresse, du
// paiement et de la marketplace.

import Image from 'next/image';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import editor from '@/public/presentation/mon-site.png';
import SiteMiniature from '@/src/components/onboarding/SiteMiniature';
import Carousel from '@/src/components/ui/Carousel';
import { sellsText, slugFromName, type SellsKey } from '@/src/lib/onboarding/sells';
import { MARKETPLACE_URL, SECTION_IDS } from '@/src/lib/presentation';
import { THEME_META } from '@/src/lib/storefront/themes';
import type { ThemeId } from '@/src/lib/storefront/types';

const SHOPS: { name: string; theme: ThemeId; sells: SellsKey[] }[] = [
  { name: 'Atelier Nafi', theme: 'KARITE', sells: ['soins'] },
  { name: 'Studio Awa', theme: 'BISSAP', sells: ['mode'] },
  { name: 'Maison Saly', theme: 'SALOUM', sells: ['bijoux'] },
  { name: 'Chez Khady', theme: 'TERANGA', sells: ['autre'] },
  { name: 'Maison Ndeye', theme: 'THIOURAYE', sells: ['parfums'] },
];

const FACTS: ReactNode[] = [
  <>Votre adresse à vous : <strong className="font-semibold text-zayan-night">votreboutique.zayan-sn.com</strong></>,
  <>Une page d’accueil que vous composez section par section, aux couleurs de votre marque</>,
  <>Paiement avec Wave ou à la livraison (Wave seul avec Jànq-bi)</>,
  <>
    Votre boutique apparaît aussi sur la{' '}
    <a href={MARKETPLACE_URL} className="font-semibold text-zayan underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-zayan">
      marketplace Zayan
    </a>
  </>,
];

export default function ShopSiteSection() {
  return (
    <section id={SECTION_IDS.site} className="scroll-mt-16 bg-white px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-display max-w-2xl text-balance text-3xl font-bold tracking-tight text-zayan-night md:text-5xl">
          Un vrai site pour votre boutique.
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
          Cinq thèmes : Karité, Bissap, Saloum, Teranga et Thiouraye, pour la beauté, la mode, les bijoux, le parfum et toutes les autres boutiques. Pendant l’essai, vous avez les cinq.
        </p>

        {/* Rendu différé hors de l'écran : les polices des thèmes ne se téléchargent qu'à l'approche de la section. */}
        <Carousel label="Boutiques en exemple" from="sm" bleed="px-5" className="mt-12" listClassName="[contain-intrinsic-size:auto_22rem] [content-visibility:auto] sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {SHOPS.map((shop) => (
            <li key={shop.theme}>
              <SiteMiniature theme={shop.theme} name={shop.name} slug={slugFromName(shop.name)} text={sellsText(shop.sells)} />
              {/* Le résumé de la miniature dit déjà le nom et le thème aux lecteurs d'écran. */}
              <p aria-hidden className="mt-3 text-[15px] font-semibold text-zayan-night">
                {shop.name}, thème {THEME_META[shop.theme].name}
              </p>
            </li>
          ))}
        </Carousel>

        <div className="mt-20 grid items-center gap-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-16">
          <div className="overflow-hidden rounded-xl bg-white shadow-[0_40px_90px_-40px_rgba(36,6,26,0.4)] ring-1 ring-neutral-200">
            <Image
              src={editor}
              alt="Éditeur Mon site d’une boutique de démonstration : les sections de la page d’accueil et leur aperçu"
              placeholder="blur"
              sizes="(min-width: 1024px) 40rem, 100vw"
              className="h-auto w-full"
            />
          </div>
          <div>
            <h3 className="font-display text-2xl font-bold tracking-tight text-zayan-night">Vous gardez la main sur votre site.</h3>
            <ul className="mt-6 space-y-3.5">
              {FACTS.map((fact, i) => (
                <li key={i} className="flex items-start gap-3 text-[16px] text-ink-soft">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-zayan" aria-hidden />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
