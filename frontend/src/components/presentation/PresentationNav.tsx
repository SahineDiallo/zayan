// Navigation de la page de présentation, collante. Sur téléphone, le menu est
// un <details> (MobileMenu) : il s'ouvre sans JavaScript.

import Image from 'next/image';
import { Menu, X } from 'lucide-react';
import { SignupLink } from '@/src/components/presentation/CtaLinks';
import MobileMenu from '@/src/components/presentation/MobileMenu';
import { LOGIN_URL, MARKETPLACE_URL, SECTION_IDS } from '@/src/lib/presentation';

const LINKS = [
  { label: 'Fonctionnalités', href: `#${SECTION_IDS.features}` },
  { label: 'Assistant', href: `#${SECTION_IDS.assistant}` },
  { label: 'Tarifs', href: `#${SECTION_IDS.pricing}` },
  { label: 'Marketplace', href: MARKETPLACE_URL },
];

const LINK = 'rounded-md text-[15px] font-medium text-neutral-600 transition-colors hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-zayan';

export default function PresentationNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-neutral-200/70 bg-white/85 backdrop-blur-md">
      <nav aria-label="Navigation principale" className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5">
        <a href="#haut" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zayan" aria-label="Zayan, haut de page">
          <Image src="/ZAYAAN.png" alt="Zayan" width={112} height={29} priority className="h-6 w-auto" />
        </a>

        <ul className="hidden items-center gap-8 md:flex">
          {LINKS.map((link) => (
            <li key={link.label}>
              <a href={link.href} className={LINK}>{link.label}</a>
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-5 md:flex">
          <a href={LOGIN_URL} className={LINK}>Se connecter</a>
          <SignupLink className="min-h-10 px-5 text-sm" />
        </div>

        <MobileMenu className="group relative md:hidden">
          <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full text-neutral-900 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-zayan [&::-webkit-details-marker]:hidden">
            <Menu className="h-6 w-6 group-open:hidden" aria-hidden />
            <X className="hidden h-6 w-6 group-open:block" aria-hidden />
            <span className="sr-only group-open:hidden">Ouvrir le menu</span>
            <span className="sr-only hidden group-open:inline">Fermer le menu</span>
          </summary>
          <div className="absolute right-0 top-14 w-64 rounded-2xl border border-neutral-200 bg-white p-3 shadow-xl">
            <ul className="flex flex-col">
              {[...LINKS, { label: 'Se connecter', href: LOGIN_URL }].map((link) => (
                <li key={link.label}>
                  <a href={link.href} className={`${LINK} flex min-h-11 items-center px-3`}>{link.label}</a>
                </li>
              ))}
            </ul>
            <SignupLink className="mt-2 w-full" />
          </div>
        </MobileMenu>
      </nav>
    </header>
  );
}
