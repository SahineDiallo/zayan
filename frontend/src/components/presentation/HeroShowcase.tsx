// Le produit d'un coup d'œil, sous le titre de l'accueil : le site d'une
// boutique de démonstration sur ordinateur, ses commandes sur téléphone (espace
// vendeur) et une commande qui arrive. Le site et les commandes sont de vraies
// captures ; la carte reprend un produit de la même boutique (zayden).

import Image from 'next/image';
import { ShoppingBag } from 'lucide-react';
import site from '@/public/presentation/accueil-site.jpg';
import commandes from '@/public/presentation/commandes-mobile.png';
import FestiveGarland from '@/src/components/presentation/FestiveGarland';
import FestiveSparkles from '@/src/components/presentation/FestiveSparkles';
import PhoneShot from '@/src/components/presentation/PhoneShot';
import { PRUNE_DOTS } from '@/src/components/presentation/vitrine';

export default function HeroShowcase({ festive = false }: { festive?: boolean }) {
  return (
    <div className="px-3 sm:px-4">
      <div
        data-vitrine
        className={`relative mx-auto max-w-[80rem] overflow-hidden rounded-[2rem] px-5 pb-12 sm:px-12 sm:pb-16 lg:rounded-[2.5rem] lg:px-24 lg:pb-20 ${PRUNE_DOTS} ${festive ? 'pt-16 sm:pt-20' : 'pt-10 sm:pt-14 lg:pt-16'}`}
      >
        {festive && <FestiveSparkles />}
        {festive && <FestiveGarland />}

        <div className="relative mx-auto max-w-[56rem]">
          <div className="overflow-hidden rounded-lg bg-white shadow-[0_40px_80px_-30px_rgba(36,6,26,0.7)] ring-1 ring-black/5 sm:rounded-xl">
            <div aria-hidden className="flex h-6 items-center gap-1 bg-neutral-100 px-2.5 sm:h-8 sm:gap-1.5 sm:px-3">
              <span className="h-1.5 w-1.5 rounded-full bg-neutral-300 sm:h-2.5 sm:w-2.5" />
              <span className="h-1.5 w-1.5 rounded-full bg-neutral-300 sm:h-2.5 sm:w-2.5" />
              <span className="h-1.5 w-1.5 rounded-full bg-neutral-300 sm:h-2.5 sm:w-2.5" />
              <span className="mx-auto rounded bg-white px-3 py-0.5 text-[9px] text-neutral-500 sm:rounded-md sm:text-xs">
                zayden.zayan-sn.com
              </span>
            </div>
            <Image
              src={site}
              alt="Site d’une boutique de démonstration sur ordinateur : page d’accueil avec sa bannière"
              placeholder="blur"
              priority
              sizes="(min-width: 1024px) 56rem, 92vw"
              className="h-auto w-full"
            />
          </div>

          <div className="absolute -bottom-7 -right-1 w-[5.5rem] sm:-bottom-10 sm:-right-6 sm:w-[9rem] lg:-right-14 lg:w-[12rem]">
            <PhoneShot
              src={commandes}
              alt="Page Commandes de l’espace vendeur sur téléphone : deux ventes en boutique, payées et livrées"
              sizes="(min-width: 1024px) 12rem, (min-width: 640px) 9rem, 5.5rem"
              small
            />
          </div>

          <div
            aria-hidden
            className="absolute -bottom-8 -left-6 hidden w-[18.5rem] items-center gap-3 rounded-2xl bg-white p-3.5 text-left text-zayan-night shadow-[0_24px_50px_-20px_rgba(36,6,26,0.6)] md:flex lg:-left-14"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zayan/10 text-zayan">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs text-ink-muted">Nouvelle commande, à l’instant</span>
              <span className="block truncate text-sm font-semibold">Coffret Rituel karité</span>
              <span className="block text-sm">
                <span className="font-semibold">12 500 FCFA</span>
                <span className="text-ink-muted">, payée avec Wave</span>
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
