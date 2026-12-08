// « Tout au même endroit » : les quatre piliers de Zayan en phrases courtes,
// à côté des vrais écrans d'une boutique de démonstration (tableau de bord,
// caisse sur téléphone). Captures : zayan-notes/essais/captures_presentation.js.

import Image from 'next/image';
import { Globe, PackageCheck, Users, Wallet } from 'lucide-react';
import dashboard from '@/public/presentation/tableau-de-bord.png';
import pos from '@/public/presentation/caisse.png';
import { VITRINE } from '@/src/components/presentation/vitrine';
import { SECTION_IDS } from '@/src/lib/presentation';

const PILLARS = [
  {
    icon: Globe,
    title: 'Vendre en ligne',
    text: 'Votre site à votre nom et votre place sur la marketplace Zayan. Vos clientes paient avec Wave ou à la livraison.',
  },
  {
    icon: Wallet,
    title: 'Encaisser en boutique',
    text: 'La caisse tient dans votre téléphone : espèces ou Wave. Ces ventes s’ajoutent à vos commandes en ligne.',
  },
  {
    icon: PackageCheck,
    title: 'Gérer sans tableur',
    text: 'Stock sur plusieurs emplacements, alertes de stock bas, clients, dépenses et rapports de ventes.',
  },
  {
    icon: Users,
    title: 'L’équipe et les factures',
    text: 'Un compte par employé, avec les seuls accès dont il a besoin. Factures, devis et avoirs.',
  },
];

export default function Pillars() {
  return (
    <section id={SECTION_IDS.features} className={`scroll-mt-16 bg-zayan-soft px-5 py-20 md:py-28 ${VITRINE}`}>
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
        <div>
          <h2 className="font-display text-balance text-3xl font-bold tracking-tight text-zayan-night md:text-5xl">
            Tout votre commerce, au même endroit.
          </h2>
          <p className="mt-4 text-lg text-ink-soft">Une seule application pour vendre et gérer, en boutique comme en ligne.</p>
          <ul className="mt-10 space-y-7">
            {PILLARS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zayan/10 text-zayan">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold tracking-tight text-zayan-night">{title}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-ink-soft">{text}</p>
                </div>
              </li>
            ))}
          </ul>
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
    </section>
  );
}
