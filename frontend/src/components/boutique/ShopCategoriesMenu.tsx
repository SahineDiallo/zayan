'use client';

// Menu déroulant « Boutique » de l'en-tête, sur ordinateur : tous les
// produits, puis chaque famille où la boutique a des produits, avec ses
// sous-catégories. S'ouvre au survol de la souris ou au clic (Entrée, Espace
// au clavier) ; se ferme par Échap (le focus revient au bouton), un clic ou
// le focus ailleurs, la sortie de la souris ou le choix d'une page. Le
// panneau prend toute la largeur sous l'en-tête, qui le positionne (sticky).

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useShopHref } from './ShopSiteContext';
import { categoryPath, type ShopCategory } from '@/src/lib/storefront/shopCategories';

/** Sous-catégories montrées par famille ; au-delà, un lien « Tout voir ». */
const VISIBLE_CHILDREN = 6;

export interface ShopCategoriesMenuProps {
  label: string;
  categories: ShopCategory[];
  /** Slug de la catégorie affichée, ou null. */
  currentSlug: string | null;
  /** Classes du bouton, les mêmes que les autres liens du menu. */
  className: string;
}

export default function ShopCategoriesMenu({ label, categories, currentSlug, className }: ShopCategoriesMenuProps) {
  const shopHref = useShopHref();
  const pathname = usePathname();
  // Ouvert sur une page donnée : changer de page le ferme.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const root = useRef<HTMLLIElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);
  const panelId = useId();

  const cancelClose = () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const show = () => {
    cancelClose();
    setOpenOn(pathname);
  };
  const close = () => {
    cancelClose();
    setOpenOn(null);
  };
  // Le temps de passer du bouton au panneau sans qu'il se referme.
  const closeSoon = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpenOn(null), 250);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenOn(null);
      button.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenOn(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  useEffect(() => cancelClose, []);

  const linkClass = (current: boolean) =>
    `rounded-sm hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${
      current ? 'underline underline-offset-4' : ''
    }`;

  return (
    <li
      ref={root}
      onPointerEnter={(event) => event.pointerType === 'mouse' && show()}
      onPointerLeave={(event) => event.pointerType === 'mouse' && closeSoon()}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) close();
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? close() : show())}
        className={`${className} gap-1`}
      >
        {label}
        <ChevronDown aria-hidden className={`h-4 w-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>

      <div
        id={panelId}
        hidden={!open}
        className="absolute inset-x-0 top-full border-b border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-lg"
      >
        <div className="site-container grid gap-x-10 gap-y-6 px-4 py-8 lg:grid-cols-[12rem_1fr]">
          <Link
            href={shopHref('/boutique')}
            onClick={close}
            className={`font-heading self-start text-xl ${linkClass(false)}`}
          >
            Tous les produits
          </Link>
          <ul className="grid grid-cols-2 gap-x-8 gap-y-6 lg:grid-cols-3 xl:grid-cols-4">
            {categories.map((family) => (
              <li key={family.slug}>
                <Link
                  href={shopHref(categoryPath(family.slug))}
                  onClick={close}
                  aria-current={currentSlug === family.slug ? 'page' : undefined}
                  className={`text-[15px] font-semibold ${linkClass(currentSlug === family.slug)}`}
                >
                  {family.name}
                  <span className="ml-1.5 text-xs font-normal tabular-nums text-[var(--ink-muted)]">{family.count}</span>
                </Link>
                {family.children.length > 0 && (
                  <ul className="mt-2.5 space-y-2 text-sm text-[var(--ink-muted)]">
                    {family.children.slice(0, VISIBLE_CHILDREN).map((child) => (
                      <li key={child.slug}>
                        <Link
                          href={shopHref(categoryPath(child.slug))}
                          onClick={close}
                          aria-current={currentSlug === child.slug ? 'page' : undefined}
                          className={`hover:text-[var(--ink)] ${linkClass(currentSlug === child.slug)}`}
                        >
                          {child.name}
                          <span className="ml-1.5 text-xs tabular-nums">{child.count}</span>
                        </Link>
                      </li>
                    ))}
                    {family.children.length > VISIBLE_CHILDREN && (
                      <li>
                        <Link
                          href={shopHref(categoryPath(family.slug))}
                          onClick={close}
                          aria-label={`Tout voir dans ${family.name}`}
                          className={`font-medium text-[var(--ink)] ${linkClass(false)}`}
                        >
                          Tout voir
                        </Link>
                      </li>
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}
