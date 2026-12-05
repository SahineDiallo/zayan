// Lancez-vous en 3 étapes (l'inscription, /devenir-vendeur, compte trois
// écrans : identité, visuels, paiement).

import { SignupLink } from '@/src/components/presentation/CtaLinks';
import { SECTION_IDS } from '@/src/lib/presentation';

const STEPS = [
  { title: 'Créez votre boutique', text: "Nom, visuels et paiement : l'inscription tient en trois écrans." },
  { title: 'Ajoutez vos produits', text: "Depuis votre espace, ou en un message à l'assistant WhatsApp." },
  { title: 'Vendez en ligne et en caisse', text: 'Votre site est en ligne, votre caisse est prête.' },
];

export default function Steps() {
  return (
    <section id={SECTION_IDS.steps} className="scroll-mt-16 border-t border-neutral-200 px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl text-center">
        <h2 className="text-balance text-3xl font-extrabold tracking-tight text-neutral-950 md:text-5xl">Lancez-vous en 3 étapes.</h2>
        <ol className="mt-14 grid gap-10 text-left md:grid-cols-3 md:gap-8">
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zayan text-lg font-extrabold text-white">{i + 1}</span>
              <h3 className="mt-5 text-xl font-bold tracking-tight text-neutral-950">{step.title}</h3>
              <p className="mt-2 text-[16px] leading-relaxed text-neutral-600">{step.text}</p>
            </li>
          ))}
        </ol>
        <div className="mt-14">
          <SignupLink />
        </div>
      </div>
    </section>
  );
}
