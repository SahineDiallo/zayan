// Lancez-vous : le compte (Google ou e-mail), les quatre questions de
// l'assistant /devenir-vendeur (nom, offres, thème, numéros), puis la carte
// des premiers pas (capture d'une boutique de démonstration).

import Image from 'next/image';
import firstSteps from '@/public/presentation/premiers-pas.png';
import { SignupLink } from '@/src/components/presentation/CtaLinks';
import { VITRINE } from '@/src/components/presentation/vitrine';
import { SECTION_IDS } from '@/src/lib/presentation';

const STEPS = [
  { title: 'Créez votre compte', text: 'Avec Google ou votre adresse e-mail.' },
  {
    title: 'Répondez à quatre questions',
    text: 'Le nom de votre boutique, ce que vous vendez, le thème et vos numéros : votre site est en ligne.',
  },
  {
    title: 'Suivez vos premiers pas',
    text: 'Sur votre tableau de bord, une carte vous guide : logo, premier produit, livraison, site et lien à partager.',
  },
];

export default function Steps() {
  return (
    <section id={SECTION_IDS.steps} className={`scroll-mt-16 bg-zayan-soft px-5 py-20 md:py-28 ${VITRINE}`}>
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-balance text-[2.375rem] font-normal tracking-[-0.01em] text-zayan-night md:text-[3.5rem] leading-[1.05]">
            En ligne aujourd’hui, en trois étapes.
          </h2>
          <ol className="mt-10 space-y-8">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zayan text-lg font-extrabold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-display text-2xl font-normal tracking-[-0.01em] text-zayan-night leading-[1.05]">{step.title}</h3>
                  <p className="mt-1.5 text-[16px] leading-relaxed text-ink-soft">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-11">
            <SignupLink />
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl bg-white shadow-[0_40px_90px_-45px_rgba(36,6,26,0.45)] ring-1 ring-neutral-200">
          <Image
            src={firstSteps}
            alt="Carte des premiers pas d’une boutique de démonstration : trois étapes faites sur cinq"
            placeholder="blur"
            sizes="(min-width: 1024px) 36rem, 100vw"
            className="h-auto w-full"
          />
        </div>
      </div>
    </section>
  );
}
