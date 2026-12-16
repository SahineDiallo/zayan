// Navigation de la page de présentation, collante. Sur téléphone, le menu est
// un <details> (MobileMenu) : il s'ouvre sans JavaScript.

import Image from 'next/image';
import { Menu, Store, X } from 'lucide-react';
import { SignupLink } from '@/src/components/presentation/CtaLinks';
import MobileMenu from '@/src/components/presentation/MobileMenu';
import { LOGIN_URL, MARKETPLACE_URL, SECTION_IDS } from '@/src/lib/presentation';
import { MARKETPLACE_PUBLIC } from '@/src/lib/shopUrl';

const LINKS = [
  { label: 'Fonctionnalités', id: SECTION_IDS.features },
  { label: 'Assistant', id: SECTION_IDS.assistant },
  { label: 'Tarifs', id: SECTION_IDS.pricing },
];

const LINK = 'rounded-md text-[15px] font-medium text-ink-soft transition-colors hover:text-zayan-night focus-visible:outline-2 focus-visible:outline-zayan';

/**
 * `home` : vide sur l'accueil (ancres de la page) ; sur une page de module,
 * l'adresse de l'accueil (PRESENTATION_HOME), que les ancres suivent.
 */
export default function PresentationNav({ home = '' }: { home?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200/70 bg-white/85 backdrop-blur-md">
      <nav aria-label="Navigation principale" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5">
        <a href={home || '#haut'} className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zayan" aria-label={home ? 'Zayan, accueil' : 'Zayan, haut de page'}>
          <Image src="/ZAYAAN.png" alt="Zayan" width={112} height={29} priority className="h-6 w-auto" />
        </a>

        <ul className="hidden items-center gap-7 lg:flex">
          {LINKS.map((link) => (
            <li key={link.label}>
              <a href={`${home}#${link.id}`} className={LINK}>{link.label}</a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2 md:gap-5">
          {/* La marketplace en bouton, visible à toutes les tailles : c'est là que les clients achètent. Cachée tant qu'elle n'est pas publique. */}
          {MARKETPLACE_PUBLIC && <a
            href={MARKETPLACE_URL}
            data-marketplace
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-zayan/30 bg-zayan/5 px-4 text-sm font-semibold text-zayan transition-colors hover:border-zayan hover:bg-zayan/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan"
          >
            <Store className="hidden h-4 w-4 sm:block" aria-hidden />
            Marketplace
          </a>}
          <a href={LOGIN_URL} className={`${LINK} hidden md:inline`}>Se connecter</a>
          <span className="hidden md:block">
            <SignupLink className="min-h-10 px-5 text-sm" />
          </span>
          <MobileMenu className="group relative lg:hidden">
            <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full text-zayan-night hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-zayan [&::-webkit-details-marker]:hidden">
              <Menu className="h-6 w-6 group-open:hidden" aria-hidden />
              <X className="hidden h-6 w-6 group-open:block" aria-hidden />
              <span className="sr-only group-open:hidden">Ouvrir le menu</span>
              <span className="sr-only hidden group-open:inline">Fermer le menu</span>
            </summary>
            <div className="absolute right-0 top-14 w-64 rounded-2xl border border-neutral-200 bg-white p-3 shadow-xl">
              <ul className="flex flex-col">
                {LINKS.map((link) => (
                  <li key={link.label}>
                    <a href={`${home}#${link.id}`} className={`${LINK} flex min-h-11 items-center px-3`}>{link.label}</a>
                  </li>
                ))}
                <li className="md:hidden">
                  <a href={LOGIN_URL} className={`${LINK} flex min-h-11 items-center px-3`}>Se connecter</a>
                </li>
              </ul>
              <SignupLink className="mt-2 w-full md:hidden" />
            </div>
          </MobileMenu>
        </div>
      </nav>
    </header>
  );
}
