// Grille des modules de Zayan (lib/presentationModules.ts) : une carte par
// module, qui mène à sa page. Sur l'accueil (Pillars) et en bas de chaque
// page de module, sans le module de la page (`exclude`) et sur trois colonnes
// (neuf cartes). Sur téléphone, les cartes défilent en carrousel. « Voir le module » en bas de chaque carte dit qu'elle
// s'ouvre, aussi sur téléphone où rien ne réagit au survol.

import { ArrowRight } from 'lucide-react';
import Carousel from '@/src/components/ui/Carousel';
import { featurePath } from '@/src/lib/presentation';
import { MODULES } from '@/src/lib/presentationModules';

export default function ModuleGrid({ exclude }: { exclude?: string }) {
  const columns = exclude ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-5';
  return (
    <Carousel label="Modules de Zayan" from="sm" bleed="px-5" listClassName={`sm:gap-3 ${columns}`}>
      {MODULES.filter((item) => item.slug !== exclude).map(({ slug, icon: Icon, name, summary }) => (
        <li key={slug}>
          <a
            href={featurePath(slug)}
            className={`group flex h-full gap-4 rounded-2xl bg-white p-5 ring-1 ring-zayan-night/5 transition-shadow hover:shadow-[0_18px_40px_-24px_rgba(36,6,26,0.4)] hover:ring-zayan/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zayan ${exclude ? '' : 'xl:flex-col xl:gap-3'}`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zayan/10 text-zayan">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div className="flex flex-1 flex-col">
              <h3 className="font-display text-base font-bold tracking-tight text-zayan-night group-hover:text-zayan">{name}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">{summary}</p>
              <span data-module-cue aria-hidden className="mt-auto inline-flex items-center gap-1.5 pt-3 text-sm font-semibold text-zayan">
                Voir le module
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
              </span>
            </div>
          </a>
        </li>
      ))}
    </Carousel>
  );
}
