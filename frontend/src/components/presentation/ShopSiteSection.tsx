// Le site de la boutique : la même boutique de démonstration dans chacun des
// cinq thèmes (vraies captures sur téléphone, public/presentation/themes),
// puis l'éditeur « Mon site » d'une boutique de démonstration, à côté de
// l'adresse, du paiement et de la marketplace.

import Image, { type StaticImageData } from 'next/image';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import editor from '@/public/presentation/mon-site.png';
import bissap from '@/public/presentation/themes/bissap.png';
import karite from '@/public/presentation/themes/karite.png';
import saloum from '@/public/presentation/themes/saloum.png';
import teranga from '@/public/presentation/themes/teranga.png';
import thiouraye from '@/public/presentation/themes/thiouraye.png';
import Carousel from '@/src/components/ui/Carousel';
import { MARKETPLACE_URL, SECTION_IDS } from '@/src/lib/presentation';
import { THEME_META } from '@/src/lib/storefront/themes';
import type { ThemeId } from '@/src/lib/storefront/types';

const THEME_SHOTS: { theme: ThemeId; image: StaticImageData }[] = [
  { theme: 'KARITE', image: karite },
  { theme: 'BISSAP', image: bissap },
  { theme: 'SALOUM', image: saloum },
  { theme: 'TERANGA', image: teranga },
  { theme: 'THIOURAYE', image: thiouraye },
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
          Cinq thèmes : Karité, Bissap, Saloum, Teranga et Thiouraye, pour la beauté, la mode, les bijoux, le parfum et toutes les autres boutiques. Pendant l’essai, vous avez les cinq. Ci-dessous, la même boutique dans chacun d’eux.
        </p>

        {/* Cinq téléphones sur une rangée ; 3 + 2 centrés sur tablette (grille de 6, chaque téléphone sur 2) ;
            deux à la fois dans le carrousel du téléphone. */}
        <Carousel label="Les cinq thèmes" from="sm" bleed="px-5" size="half" className="mt-12" listClassName="sm:grid-cols-6 sm:gap-6 sm:[&>li]:col-span-2 sm:[&>li:nth-child(4)]:col-start-2 lg:grid-cols-5 lg:[&>li]:col-span-1 lg:[&>li:nth-child(4)]:col-start-auto">
          {THEME_SHOTS.map(({ theme, image }) => (
            <li key={theme}>
              <figure>
                <div className="rounded-[1.6rem] bg-neutral-950 p-1.5 shadow-[0_30px_60px_-30px_rgba(36,6,26,0.55)]">
                  <Image
                    src={image}
                    alt={`Page d’accueil d’une boutique de démonstration sur téléphone, thème ${THEME_META[theme].name}`}
                    placeholder="blur"
                    sizes="(min-width: 1024px) 13rem, (min-width: 640px) 30vw, 44vw"
                    className="h-auto w-full rounded-[1.25rem]"
                  />
                </div>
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
