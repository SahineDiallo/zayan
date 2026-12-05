// Le site de la boutique : son adresse sur zayan-sn.com, les six modèles
// (vendors : storefront_templates), le paiement et la marketplace.

import { ArrowUpRight, Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { MARKETPLACE_URL, SECTION_IDS } from '@/src/lib/presentation';

/** Vignette abstraite de chaque modèle, pour en donner l'allure. */
const TEMPLATES: { name: string; preview: ReactNode }[] = [
  {
    name: 'Minimal',
    preview: (
      <div className="flex h-full flex-col items-center gap-1.5 p-2.5">
        <span className="h-1.5 w-8 rounded-full bg-neutral-800" />
        <span className="grid w-full flex-1 grid-cols-3 gap-1">{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className="rounded-sm bg-neutral-200" />)}</span>
      </div>
    ),
  },
  {
    name: 'Split',
    preview: (
      <div className="grid h-full grid-cols-2">
        <span className="bg-zayan/70" />
        <span className="flex flex-col justify-center gap-1 p-2"><span className="h-1.5 w-10 rounded-full bg-neutral-800" /><span className="h-1 w-8 rounded-full bg-neutral-300" /><span className="mt-1 h-2.5 w-7 rounded-full bg-zayan" /></span>
      </div>
    ),
  },
  {
    name: 'Éditorial',
    preview: (
      <div className="flex h-full flex-col justify-end gap-1 bg-[#f4ece6] p-2.5">
        <span className="font-serif text-[15px] italic leading-none text-neutral-900">Éclat</span>
        <span className="h-1 w-12 rounded-full bg-neutral-400" />
      </div>
    ),
  },
  {
    name: 'Cosmika',
    preview: (
      <div className="flex h-full flex-col">
        <span className="h-1/2 bg-gradient-to-r from-zayan to-[#e879c6]" />
        <span className="grid flex-1 grid-cols-4 gap-1 p-1.5">{[0, 1, 2, 3].map((i) => <span key={i} className="rounded-full bg-neutral-200" />)}</span>
      </div>
    ),
  },
  {
    name: 'Panorama',
    preview: (
      <div className="flex h-full flex-col gap-1 p-1.5">
        <span className="h-3/5 rounded-sm bg-gradient-to-r from-[#d8b4a0] via-[#c08a73] to-[#8c5a48]" />
        <span className="grid flex-1 grid-cols-3 gap-1">{[0, 1, 2].map((i) => <span key={i} className="rounded-sm bg-neutral-200" />)}</span>
      </div>
    ),
  },
  {
    name: 'Vitrine',
    preview: (
      <div className="grid h-full grid-cols-[1.4fr_1fr] gap-1 p-1.5">
        <span className="rounded-sm bg-zayan-dark/80" />
        <span className="grid grid-rows-2 gap-1"><span className="rounded-sm bg-neutral-200" /><span className="rounded-sm bg-neutral-300" /></span>
      </div>
    ),
  },
];

const FACTS: ReactNode[] = [
  <>Votre adresse à vous : <strong className="font-semibold text-neutral-950">votreboutique.zayan-sn.com</strong></>,
  <>Paiement avec Wave ou à la livraison (Wave seul avec Jànq-bi)</>,
  <>
    Votre boutique apparaît aussi sur la{' '}
    <a href={MARKETPLACE_URL} className="inline-flex items-center font-semibold text-zayan underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-zayan">
      marketplace Zayan<ArrowUpRight className="h-4 w-4" aria-hidden />
    </a>
  </>,
];

export default function ShopSiteSection() {
  return (
    <section id={SECTION_IDS.site} className="scroll-mt-16 px-5 py-20 md:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-zayan">Site de boutique</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-neutral-950 md:text-5xl">Un vrai site pour votre boutique.</h2>
          <p className="mt-5 text-lg leading-relaxed text-neutral-600">Choisissez parmi six modèles et donnez votre style à votre boutique en ligne.</p>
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
          <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-6">
            {TEMPLATES.map((template) => (
              <li key={template.name}>
                <div className="aspect-[4/3] overflow-hidden rounded-lg bg-white ring-1 ring-neutral-200" aria-hidden>{template.preview}</div>
                <p className="mt-2 text-center text-[13px] font-medium text-neutral-700">{template.name}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
