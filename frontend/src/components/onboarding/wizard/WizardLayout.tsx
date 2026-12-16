// Cadre de l'assistant (spec D2 §3.1) : à gauche l'étape, l'avancement, la
// question et les boutons ; à droite la miniature du site, derrière la vague
// prune. Sur téléphone, la miniature est une carte repliable en haut, et les
// boutons restent fixés en bas de l'écran.

import type { ReactNode, Ref } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import WaveDivider, { PRUNE_PANEL } from '@/src/components/onboarding/WaveDivider';
import { ZAYAN_HOME_URL } from '@/src/lib/shopUrl';

export const WIZARD_STEPS = 4;

type Props = {
  step: number;
  title: string;
  titleRef: Ref<HTMLHeadingElement>;
  hint?: string;
  error?: string | null;
  preview: ReactNode;
  footer: ReactNode;
  children: ReactNode;
};

export default function WizardLayout({ step, title, titleRef, hint, error, preview, footer, children }: Props) {
  return (
    <div className="min-h-screen bg-cockpit-surface font-cockpit-body text-cockpit-on-surface lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-h-screen flex-col">
        <div className="px-5 pt-5 sm:px-8 lg:px-12 lg:pt-8">
          <Link href={ZAYAN_HOME_URL} className="inline-flex">
            <Image src="/ZAYAAN.png" alt="Zayan" width={153} height={40} className="h-6 w-auto object-contain" priority />
          </Link>
        </div>

        <details className="group mx-5 mt-4 rounded-xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest sm:mx-8 lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
            Aperçu de votre site
            <ChevronDown aria-hidden className="h-4 w-4 text-cockpit-on-surface-variant motion-safe:transition-transform group-open:rotate-180" />
          </summary>
          <div className="px-4 pb-4">{preview}</div>
        </details>

        <div className="flex flex-1 flex-col px-5 pb-32 pt-8 sm:px-8 lg:justify-center lg:px-12 lg:pb-12">
          <div className="mx-auto w-full max-w-[30rem]">
            <p className="text-sm font-medium text-cockpit-on-surface-variant">
              Étape {step + 1} sur {WIZARD_STEPS}
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cockpit-primary-fixed/50" aria-hidden>
              <div
                className="h-full rounded-full bg-cockpit-primary-container motion-safe:transition-[width] motion-safe:duration-500"
                style={{ width: `${((step + 1) / WIZARD_STEPS) * 100}%` }}
              />
            </div>

            <h1 ref={titleRef} tabIndex={-1} className="mt-7 font-cockpit-display text-[1.75rem] font-bold leading-tight outline-none">
              {title}
            </h1>
            {hint && <p className="mt-2 text-sm text-cockpit-on-surface-variant">{hint}</p>}

            <div key={step} className="sf-fade mt-6">
              {children}
            </div>

            {error && (
              <p role="alert" className="mt-5 rounded-lg border border-cockpit-error/30 bg-cockpit-error-container px-3 py-2 text-sm text-cockpit-error">
                {error}
              </p>
            )}

            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-cockpit-outline-variant/30 bg-cockpit-surface/95 px-5 py-3 backdrop-blur sm:px-8 lg:static lg:mt-8 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
              <div className="mx-auto flex w-full max-w-[30rem] items-center gap-3">{footer}</div>
            </div>
          </div>
        </div>
      </div>

      <div className={`relative hidden items-center overflow-hidden lg:flex ${PRUNE_PANEL}`}>
        <WaveDivider orientation="vertical" />
        <div data-apercu className="relative mx-auto w-full max-w-[36rem] py-16 pl-20 pr-12 xl:pl-24">
          {preview}
        </div>
      </div>
    </div>
  );
}
