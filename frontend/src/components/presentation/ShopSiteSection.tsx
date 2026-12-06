// Le site de la boutique : son adresse sur zayan-sn.com, les trois thèmes
// (vendors : storefront_themes), le paiement et la marketplace.

import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { MARKETPLACE_URL, SECTION_IDS } from '@/src/lib/presentation';
import { THEME_META } from '@/src/lib/storefront/themes';

/** Vignette abstraite de chaque thème, pour en donner l'allure. */
const THEMES: { id: keyof typeof THEME_META; preview: ReactNode }[] = [
  {
    id: 'KARITE',
    preview: (
      <div className="flex h-full flex-col items-center bg-[#f7eef3] px-3 pt-3">
        <span className="h-10 w-8 rounded-t-full bg-zayan/60" />
        <span className="mt-1.5 h-1.5 w-12 rounded-full bg-neutral-800" />
        <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="mt-auto h-3 w-[calc(100%+1.5rem)] fill-white"><path d="M0 6 Q25 0 50 6 T100 6 V12 H0Z" /></svg>
      </div>
    ),
  },
  {
    id: 'BISSAP',
    preview: (
      <div className="relative flex h-full flex-col justify-center gap-1 overflow-hidden bg-zayan p-3">
        <span className="h-2.5 w-14 bg-white" />
        <span className="h-2.5 w-10 bg-white" />
        <span className="mt-1 h-2.5 w-8 bg-neutral-950" />
        <span className="absolute -bottom-3 -right-3 h-12 w-12 rounded-full border-[3px] border-dashed border-white/40" />
        <span className="absolute inset-x-0 bottom-0 h-3 bg-white [clip-path:polygon(0_100%,100%_0,100%_100%)]" />
      </div>
    ),
  },
  {
    id: 'SALOUM',
    preview: (
      <div className="flex h-full flex-col items-center bg-white">
        <span className="h-3/5 w-full bg-gradient-to-b from-[#d9cfc4] to-[#b9a999]" />
        <span className="mt-2 h-1 w-14 bg-neutral-800" />
        <span className="mt-1.5 h-px w-6 bg-neutral-400" />
      </div>
    ),
  },
];

const FACTS: ReactNode[] = [
  <>Votre adresse à vous : <strong className="font-semibold text-neutral-950">votreboutique.zayan-sn.com</strong></>,
  <>Paiement avec Wave ou à la livraison (Wave seul avec Jànq-bi)</>,
  <>
    Votre boutique apparaît aussi sur la{' '}
    <a href={MARKETPLACE_URL} className="font-semibold text-zayan underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-zayan">
      marketplace Zayan
    </a>
  </>,
];

export default function ShopSiteSection() {
  return (
    <section id={SECTION_IDS.site} className="scroll-mt-16 px-5 py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-2">
        <div>
          <h2 className="text-balance text-3xl font-extrabold tracking-tight text-neutral-950 md:text-5xl">Un vrai site pour votre boutique.</h2>
          <p className="mt-5 text-lg leading-relaxed text-neutral-600">Trois thèmes, une page d’accueil que vous composez section par section, et les couleurs de votre marque.</p>
          <ul className="mt-8 space-y-3.5">
            {FACTS.map((fact, i) => (
              <li key={i} className="flex items-start gap-3 text-[16px] text-neutral-700">
                <Check className="mt-1 h-4 w-4 shrink-0 text-zayan" aria-hidden />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-[0_40px_90px_-40px_rgba(36,6,26,0.35)]">
          <div className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
            <span className="ml-3 rounded-md bg-white px-3 py-0.5 text-xs text-neutral-500 ring-1 ring-neutral-200">votreboutique.zayan-sn.com</span>
          </div>
          <ul className="grid grid-cols-3 gap-3 p-4 sm:gap-5 sm:p-6">
            {THEMES.map((theme) => (
              <li key={theme.id}>
                <div className="aspect-[3/4] overflow-hidden rounded-lg bg-white ring-1 ring-neutral-200" aria-hidden>{theme.preview}</div>
                <p className="mt-2.5 text-center text-[13px] font-semibold text-neutral-800">{THEME_META[theme.id].name}</p>
                <p className="text-center text-xs text-neutral-500">{THEME_META[theme.id].tagline}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
