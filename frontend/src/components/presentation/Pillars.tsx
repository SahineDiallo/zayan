// « Tout au même endroit » : les vrais écrans d'une boutique de démonstration
// (tableau de bord, caisse sur téléphone), puis la grille des modules, chacun
// avec sa page. Captures : zayan-notes/essais/captures_presentation.js.

import Image from 'next/image';
import dashboard from '@/public/presentation/tableau-de-bord.png';
import pos from '@/public/presentation/caisse.png';
import ModuleGrid from '@/src/components/presentation/ModuleGrid';
import { VITRINE } from '@/src/components/presentation/vitrine';
import { SECTION_IDS } from '@/src/lib/presentation';

export default function Pillars() {
  return (
    <section id={SECTION_IDS.features} className={`scroll-mt-16 bg-zayan-soft px-5 py-20 md:py-28 ${VITRINE}`}>
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
        <div>
          <h2 className="font-display text-balance text-[2.375rem] font-normal tracking-[-0.01em] text-zayan-night md:text-[3.5rem] leading-[1.05]">
            Fini le cahier, les calculs et les messages perdus.
          </h2>
          <p className="mt-4 text-lg text-ink-soft">Une seule application pour vendre en boutique et en ligne : chaque vente met votre stock et vos chiffres à jour.</p>
        </div>

        <div className="relative pb-10 sm:pb-16 lg:pb-20">
          <div className="overflow-hidden rounded-xl bg-white shadow-[0_40px_90px_-40px_rgba(36,6,26,0.45)] ring-1 ring-neutral-200">
            <Image
              src={dashboard}
              alt="Tableau de bord d’une boutique de démonstration : ventes de la semaine, commandes et stock"
              placeholder="blur"
              sizes="(min-width: 1024px) 40rem, 100vw"
              className="h-auto w-full"
            />
          </div>
          <div className="absolute -bottom-2 right-3 w-[30%] max-w-[11.5rem] rounded-[1.6rem] bg-neutral-950 p-1.5 shadow-[0_30px_60px_-25px_rgba(36,6,26,0.6)] sm:right-6 lg:-left-10 lg:right-auto">
            <Image
              src={pos}
              alt="Caisse d’une boutique de démonstration sur téléphone"
              placeholder="blur"
              sizes="(min-width: 1024px) 12rem, 30vw"
              className="h-auto w-full rounded-[1.25rem]"
            />
          </div>
        </div>
      </div>
      <div className="mx-auto mt-14 max-w-6xl md:mt-20">
        <ModuleGrid />
      </div>
    </section>
  );
}
