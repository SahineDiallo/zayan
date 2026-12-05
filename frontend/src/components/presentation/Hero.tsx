// Haut de la page de présentation : promesse, actions, et le produit en
// image (l'espace de gestion, avec la conversation WhatsApp par-dessus).

import { CheckCircle2 } from 'lucide-react';
import DashboardMock from '@/src/components/presentation/DashboardMock';
import { SignupLink, WhatsAppLink } from '@/src/components/presentation/CtaLinks';
import WhatsAppChat, { type ChatMessage } from '@/src/components/presentation/WhatsAppChat';

export const HERO_CHAT: ChatMessage[] = [
  { from: 'merchant', voice: { seconds: 6 } },
  { from: 'assistant', text: "Aujourd'hui : 14 ventes, 186 500 FCFA. 3 produits presque épuisés." },
  { from: 'merchant', text: 'Enregistre 2 sérums à 7 500' },
  { from: 'assistant', text: 'Je confirme : 2 × Sérum, 15 000 FCFA ? Répondez oui ou non.' },
];

export default function Hero() {
  return (
    <section data-section="hero" className="relative isolate overflow-hidden px-5 pt-14 md:pt-24">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] bg-[radial-gradient(ellipse_60%_55%_at_50%_0%,rgba(155,7,98,0.10),transparent_70%)]"
        aria-hidden
      />
      <div className="mx-auto max-w-4xl text-center">
        <p className="inline-flex items-center rounded-full border border-zayan/20 bg-zayan/5 px-3.5 py-1 text-[13px] font-medium text-zayan">
          Pour les boutiques de beauté au Sénégal
        </p>
        <h1 className="text-balance mt-6 text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.035em] text-neutral-950 sm:text-6xl lg:text-7xl">
          Votre boutique de beauté, <span className="text-zayan">en ligne et en caisse</span>.
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-neutral-600 md:text-xl">
          Site, caisse, stock et commandes au même endroit. Et un assistant WhatsApp qui comprend le français comme le wolof.
        </p>
        <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <SignupLink />
          <WhatsAppLink />
        </div>
        <p className="mt-5 text-sm text-neutral-500">
          <CheckCircle2 className="mr-1.5 inline h-4 w-4 align-[-3px] text-zayan" aria-hidden />
          7 jours d&apos;essai sur les abonnements mensuels · Paiement avec Wave
        </p>
      </div>

      {/* Grand écran : la maquette sur les trois quarts, la conversation à cheval sur son bord droit. */}
      <div className="relative mx-auto mt-14 max-w-6xl pb-16 md:mt-20 md:pb-24">
        <div className="lg:w-[72%]">
          <DashboardMock />
        </div>
        <WhatsAppChat
          messages={HERO_CHAT}
          className="mx-auto mt-6 lg:absolute lg:right-0 lg:top-14 lg:mt-0"
        />
      </div>
    </section>
  );
}
