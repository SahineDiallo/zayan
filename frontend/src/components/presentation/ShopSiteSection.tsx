// Le site de la boutique : la même boutique de démonstration dans chacun des
// cinq thèmes (vraies captures sur téléphone, public/presentation/themes),
// puis l'éditeur « Mon site » d'une boutique de démonstration, à côté de
// l'adresse, du paiement et de la marketplace.

import Image from 'next/image';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import editor from '@/public/presentation/mon-site.png';
import PhoneShot, { THEME_SHOT } from '@/src/components/presentation/PhoneShot';
import Carousel from '@/src/components/ui/Carousel';
import { MARKETPLACE_URL, SECTION_IDS } from '@/src/lib/presentation';
import { MARKETPLACE_PUBLIC } from '@/src/lib/shopUrl';
import { THEME_META, THEMES } from '@/src/lib/storefront/themes';

const FACTS: ReactNode[] = [
  <>Votre adresse à vous : <strong className="font-semibold text-zayan-night">votreboutique.zayan-sn.com</strong></>,
  <>Une page d’accueil que vous composez section par section, aux couleurs de votre marque</>,
  <>Paiement avec Wave ou à la livraison (Wave seul avec Jànq-bi)</>,
  ...(MARKETPLACE_PUBLIC ? [
    <>
      Votre boutique apparaît aussi sur la{' '}
      <a href={MARKETPLACE_URL} className="font-semibold text-zayan underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-zayan">
        marketplace Zayan
      </a>
    </>,
  ] : []),
];

export default function ShopSiteSection() {
  return (
    <section id={SECTION_IDS.site} className="scroll-mt-16 bg-white px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <h2 className="font-display max-w-2xl text-balance text-[2.375rem] font-normal tracking-[-0.01em] text-zayan-night md:text-[3.5rem] leading-[1.05]">
          Un site qui vend pour vous, jour et nuit.
        </h2>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
          Cinq thèmes : Karité, Bissap, Saloum, Teranga et Thiouraye, pour la beauté, la mode, les bijoux, le parfum et toutes les autres boutiques. Pendant l’essai, vous avez les cinq. Ci-dessous, la même boutique dans chacun d’eux.
        </p>

        {/* Cinq téléphones sur une rangée ; 3 + 2 centrés sur tablette (grille de 6, chaque téléphone sur 2) ;
            deux à la fois dans le carrousel du téléphone. */}
        <Carousel label="Les cinq thèmes" from="sm" bleed="px-5" size="half" className="mt-12" listClassName="sm:grid-cols-6 sm:gap-6 sm:[&>li]:col-span-2 sm:[&>li:nth-child(4)]:col-start-2 lg:grid-cols-5 lg:[&>li]:col-span-1 lg:[&>li:nth-child(4)]:col-start-auto">
          {THEMES.map((theme) => (
            <li key={theme}>
              <figure>
                <PhoneShot
                  src={THEME_SHOT[theme]}
                  alt={`Page d’accueil d’une boutique de démonstration sur téléphone, thème ${THEME_META[theme].name}`}
                  sizes="(min-width: 1024px) 13rem, (min-width: 640px) 30vw, 44vw"
                />
                <figcaption className="mt-3">
                  <span className="block text-[15px] font-semibold text-zayan-night">{THEME_META[theme].name}</span>
                  <span className="block text-sm text-ink-soft">{THEME_META[theme].tagline}</span>
                </figcaption>
              </figure>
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
            <h3 className="font-display text-[1.75rem] font-normal tracking-[-0.01em] text-zayan-night leading-[1.05]">Vous gardez la main sur votre site.</h3>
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
