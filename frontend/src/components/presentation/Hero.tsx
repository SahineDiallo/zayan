// Haut de la page de présentation : ce qu'est Zayan et pour qui, les deux
// actions, puis le produit d'un coup d'œil (HeroShowcase : le site d'une
// boutique, ses commandes sur téléphone et une commande qui arrive).
// Composant serveur : tout le texte est dans le HTML, même sans JavaScript.

import { ArrowUpRight, Check } from 'lucide-react';
import { SignupLink, WhatsAppLink } from '@/src/components/presentation/CtaLinks';
import HeroShowcase from '@/src/components/presentation/HeroShowcase';
import MobileSignupBar from '@/src/components/presentation/MobileSignupBar';
import { DEMO_SHOP_SLUG } from '@/src/lib/accueil/config';
import { DEMO_URL, SIGNUP_URL } from '@/src/lib/presentation';
import { shopUrl } from '@/src/lib/shopUrl';

const PROOFS = ['Paiement Wave ou à la livraison', 'Caisse avec lecteur de codes-barres', 'Assistant WhatsApp'];

/** `festive` : décoration de Noël (période des fêtes, lib/fetes/noel). */
export default function Hero({ festive = false }: { festive?: boolean }) {
  return (
    <section data-section="hero" className="relative isolate overflow-hidden bg-white pb-3 sm:pb-4">
      <div className="mx-auto max-w-4xl px-5 pb-10 pt-12 text-center md:pb-12 md:pt-14 lg:pt-16">
        <h1 className="font-display text-balance text-[2.75rem] font-normal leading-[1.02] tracking-[-0.01em] text-zayan-night sm:text-[3.5rem] lg:text-[4.5rem]">
          Le logiciel des boutiques de beauté, de mode et de bijoux.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-ink-soft md:text-xl">
          Votre site, votre caisse, votre stock et vos commandes au même endroit, sur votre téléphone comme sur ordinateur.
        </p>
        <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
          <SignupLink />
          <WhatsAppLink label="Demander une démo" href={DEMO_URL} />
        </div>
        <p className="mt-3 text-sm text-ink-muted">Gratuit pour commencer, rien à payer à l’inscription.</p>
        <ul className="mt-7 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-ink-soft">
          {PROOFS.map((proof) => (
            <li key={proof} className="flex items-center gap-1.5">
              <Check aria-hidden className="h-4 w-4 text-zayan" />
              {proof}
            </li>
          ))}
        </ul>
        <a
          href={shopUrl(DEMO_SHOP_SLUG)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 inline-flex items-center gap-1 rounded-sm text-sm font-semibold text-zayan underline decoration-zayan/30 underline-offset-4 hover:decoration-zayan focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan"
        >
          Voir une vraie boutique Zayan
          <ArrowUpRight aria-hidden className="h-4 w-4" />
          <span className="sr-only">(nouvel onglet)</span>
        </a>
      </div>

      <HeroShowcase festive={festive} />
      <MobileSignupBar href={SIGNUP_URL} />
    </section>
  );
}
