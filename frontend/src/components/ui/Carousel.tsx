'use client';
// Carrousel des listes de cartes sur téléphone : les cartes glissent de côté
// et s'arrêtent net sur chacune, la suivante dépasse pour montrer qu'on peut
// glisser. Flèches et points sous la liste ; rien ne défile tout seul. À
// partir de `from`, la liste redevient la grille donnée par `listClassName`
// et les commandes disparaissent.
//
// Les couleurs suivent le texte de la section (currentColor) : le même
// carrousel sert sur la page de présentation et sur les sites des boutiques,
// sur fond clair comme sur la couleur de la marque.

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const FROM = {
  sm: { list: 'sm:grid sm:overflow-visible sm:snap-none sm:mx-0 sm:my-0 sm:px-0 sm:py-0', controls: 'sm:hidden' },
  md: { list: 'md:grid md:overflow-visible md:snap-none md:mx-0 md:my-0 md:px-0 md:py-0', controls: 'md:hidden' },
} as const;

/** Les cartes défilent jusqu'au bord de l'écran : la marge de la section. */
const BLEED = {
  'px-4': '-mx-4 px-4 scroll-px-4',
  'px-5': '-mx-5 px-5 scroll-px-5',
} as const;

/** Largeur d'une carte sur téléphone : une seule visible, ou deux. */
const SIZE = {
  wide: '[&>li]:basis-[85%]',
  half: '[&>li]:basis-[44%]',
} as const;

type Props = {
  label: string;
  /** Les éléments `<li>` de la liste. */
  children: ReactNode;
  from: keyof typeof FROM;
  bleed: keyof typeof BLEED;
  size?: keyof typeof SIZE;
  /** Grille à partir de `from`, classes préfixées (ex. 'sm:grid-cols-2 sm:gap-6'). */
  listClassName?: string;
  className?: string;
};

type Position = { pages: number; index: number };

export default function Carousel({ label, children, from, bleed, size = 'wide', listClassName = '', className = '' }: Props) {
  const listRef = useRef<HTMLUListElement>(null);
  const [position, setPosition] = useState<Position>({ pages: 0, index: 0 });
  const count = Children.count(children);

  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list || list.children.length < 2) return;
    const first = list.children[0] as HTMLElement;
    const stride = (list.children[1] as HTMLElement).offsetLeft - first.offsetLeft;
    if (stride <= 0) return;
    const visible = Math.max(1, Math.floor(list.clientWidth / stride));
    const pages = Math.max(1, list.children.length - visible + 1);
    const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
    const index = atEnd ? pages - 1 : Math.min(pages - 1, Math.round(list.scrollLeft / stride));
    setPosition((previous) => (previous.pages === pages && previous.index === index ? previous : { pages, index }));
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    measure();
    list.addEventListener('scroll', measure, { passive: true });
    // La liste garde sa largeur quand les styles arrivent ; la première carte,
    // elle, passe de toute la largeur à sa largeur de carrousel.
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    if (list.firstElementChild) observer.observe(list.firstElementChild);
    return () => {
      list.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [measure, count]);

  const goTo = (index: number) => {
    const list = listRef.current;
    if (!list) return;
    const items = list.children;
    const target = items[Math.max(0, Math.min(items.length - 1, index))] as HTMLElement | undefined;
    if (!target) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({ left: target.offsetLeft - (items[0] as HTMLElement).offsetLeft, behavior: reduce ? 'auto' : 'smooth' });
  };

  const { pages, index } = position;
  const button =
    'grid h-10 w-10 place-items-center rounded-[var(--radius-button,999px)] border border-current/30 transition-opacity disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';

  return (
    <div role="region" aria-roledescription="carrousel" aria-label={label} className={className}>
      <ul
        ref={listRef}
        className={`relative flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain -my-4 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>li]:shrink-0 [&>li]:snap-start ${SIZE[size]} ${BLEED[bleed]} ${FROM[from].list} ${listClassName}`}
      >
        {children}
      </ul>
      {count > 1 && (
        <div className={`mt-5 flex items-center justify-center gap-4 ${FROM[from].controls}`}>
          <button type="button" className={button} aria-label="Précédent" disabled={pages < 2 || index === 0} onClick={() => goTo(index - 1)}>
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <div aria-hidden className="flex min-w-16 items-center justify-center gap-1.5">
            {pages > 1 &&
              Array.from({ length: pages }, (_, i) => (
                <span
                  key={i}
                  className={`h-2 rounded-full bg-current transition-all motion-reduce:transition-none ${i === index ? 'w-5 opacity-100' : 'w-2 opacity-30'}`}
                />
              ))}
          </div>
          <button type="button" className={button} aria-label="Suivant" disabled={pages < 2 || index >= pages - 1} onClick={() => goTo(index + 1)}>
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
