'use client';

// En-tête du site d'une boutique : son logo et son nom, son menu (réglé dans
// « Mon site », par défaut accueil, boutique, à propos, contact), son WhatsApp
// et le panier, dans la variante de son thème : logo centré (Karité), barre à
// la couleur de marque (Bissap), nom espacé et centré (Saloum), ligne simple
// avec recherche (Teranga, dont le panier passe dans la barre d'onglets). Sur téléphone, les
// pages sont dans un menu plein écran : fermeture par le bouton, Échap ou le
// choix d'une page ; le focus reste dans le menu tant qu'il est ouvert, puis
// revient au bouton. Le menu est rendu dans la racine du thème ([data-theme]).
//
// La page affichée est reconnue par le segment de la route sous
// app/boutiques/[slug] (et non par l'adresse, qui diffère entre le
// sous-domaine et le site principal).
//
// Le lien « Boutique » du menu porte les catégories où la boutique a des
// produits : menu déroulant sur ordinateur (ShopCategoriesMenu), liste sous
// « Boutique » dans le menu plein écran. Sans lien « Boutique » dans le menu
// réglé par la boutique, un lien « Catégories » s'ajoute à la fin.

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSelectedLayoutSegments } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Menu, MessageCircle, Phone, Search, ShoppingCart, X } from 'lucide-react';
import ShopCategoriesMenu from './ShopCategoriesMenu';
import { useLinkHref, useShopHref } from './ShopSiteContext';
import { useCart, useCartRestored } from '@/src/hooks/useCart';
import { PAGE_SEGMENT } from '@/src/lib/storefront/links';
import { categoryPath, shopSearchPath, type ShopCategory } from '@/src/lib/storefront/shopCategories';
import type { HeaderVariant } from '@/src/lib/storefront/themes';
import type { ResolvedPage } from '@/src/lib/storefront/types';

export interface ShopHeaderProps {
  name: string;
  /** Logo à afficher (déjà vérifié), ou null. */
  logo: string | null;
  /** Numéro lisible et lien tel:, ou null. */
  phone: { label: string; href: string } | null;
  whatsappHref: string | null;
  variant: HeaderVariant;
  menu: ResolvedPage['site']['menu'];
  /** Familles où la boutique a des produits (lib/storefront/shopCategories). */
  categories?: ShopCategory[];
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const ShopHeader = ({ name, logo, phone, whatsappHref, variant, menu, categories = [] }: ShopHeaderProps) => {
  const shopHref = useShopHref();
  const linkHref = useLinkHref();
  const segments = useSelectedLayoutSegments();
  const segment = segments[0] ?? null;
  const currentCategory = segment === 'categorie' && segments[1] ? decodeURIComponent(segments[1]) : null;
  const pathname = usePathname();
  const { itemCount } = useCart();
  // La page est rendue par le serveur, panier encore vide : le nombre
  // d'articles n'apparaît qu'une fois le panier relu (voir useCartRestored).
  const cartCount = useCartRestored() ? itemCount : 0;
  const here = pathname;
  // Ouvert sur une page donnée : changer de page (lien, retour arrière) le
  // ferme sans effet à synchroniser.
  const [openOn, setOpenOn] = useState<string | null>(null);
  // Famille dépliée dans le menu du téléphone : au départ, celle de la page affichée.
  const [expanded, setExpanded] = useState<string | null>(null);
  const currentFamily = categories.find(
    (family) => family.slug === currentCategory || family.children.some((child) => child.slug === currentCategory),
  )?.slug ?? null;
  const router = useRouter();
  const searchId = useId();
  const open = openOn === here;
  // Le menu plein écran sort de l'en-tête (son flou d'arrière-plan
  // enfermerait un élément fixe), mais reste dans la racine du thème : sinon
  // il perd les couleurs et les polices de la boutique (fond transparent).
  const [host, setHost] = useState<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const inShop = segment === 'boutique' || segment === 'categorie';
  const items = menu
    .map((item) => {
      const target = linkHref(item.link);
      if (!target) return null;
      const shop = item.link.kind === 'page' && item.link.value === '/boutique';
      const segmentOfPage = item.link.kind === 'page' ? PAGE_SEGMENT[item.link.value] : undefined;
      const active = shop ? inShop : segmentOfPage !== undefined && segmentOfPage === segment;
      return { ...target, label: item.label, active, shop };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  // Le premier lien « Boutique » porte les catégories.
  const hasCategories = categories.length > 0;
  if (hasCategories && !items.some((item) => item.shop)) {
    items.push({ href: shopHref('/boutique'), external: false, label: 'Catégories', active: inShop, shop: true });
  }
  const categoriesAt = hasCategories ? items.findIndex((item) => item.shop) : -1;
  const bar = variant === 'bar';
  const stacked = variant === 'centered' || variant === 'spaced';

  const close = () => {
    setOpenOn(null);
    trigger.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const root = panel.current;
    const button = trigger.current;
    root?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenOn(null);
        button?.focus();
        return;
      }
      if (e.key !== 'Tab' || !root) return;
      const nodes = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
  }, [open]);

  const brand = (
    <>
      {logo && (
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#eee] bg-[#f8f8f8]">
          <Image src={logo} alt="" fill sizes="40px" className="object-cover" />
        </span>
      )}
      <span
        className={`font-heading truncate ${
          variant === 'spaced' ? 'text-base uppercase tracking-[0.18em] md:text-lg' : 'text-lg font-bold md:text-xl'
        }`}
      >
        {name}
      </span>
    </>
  );

  const navLink = (item: (typeof items)[number], extra = '') =>
    item.external ? (
      <a href={item.href} target="_blank" rel="noopener noreferrer" className={extra}>
        {item.label}
      </a>
    ) : (
      <Link href={item.href} aria-current={item.active ? 'page' : undefined} className={extra}>
        {item.label}
      </Link>
    );

  const desktopNav = (
    <nav aria-label="Pages de la boutique" className={stacked ? 'hidden border-t border-[var(--line)] md:block' : 'ml-auto hidden md:block'}>
      <ul className={`flex items-center gap-1 ${stacked ? 'site-container justify-center px-4' : ''}`}>
        {items.map((item, index) => {
          const linkClass = `relative inline-flex min-h-11 items-center px-3 text-sm font-semibold transition-colors ${
            variant === 'spaced' ? 'uppercase tracking-[0.14em] text-xs' : ''
          } ${item.active ? 'underline decoration-2 underline-offset-8' : 'hover:underline hover:underline-offset-8'}`;
          return index === categoriesAt ? (
            <ShopCategoriesMenu
              key={`${item.label}-${item.href}`}
              label={item.label}
              categories={categories}
              currentSlug={currentCategory}
              className={linkClass}
            />
          ) : (
            <li key={`${item.label}-${item.href}`}>{navLink(item, linkClass)}</li>
          );
        })}
      </ul>
    </nav>
  );

  const whatsappButton = whatsappHref && (
    <a
      href={whatsappHref}
      target="_blank"
      rel="noopener noreferrer"
      className={`hidden shrink-0 items-center gap-2 rounded-[var(--radius-button)] px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 md:inline-flex ${
        bar ? 'bg-[var(--on-brand)] text-[var(--brand)]' : 'bg-[var(--brand)] text-[var(--on-brand)]'
      }`}
    >
      <MessageCircle className="h-4 w-4" />
      WhatsApp
    </a>
  );

  const cartLink = (
    <Link
      href={shopHref('/panier')}
      aria-label={cartCount > 0 ? `Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}` : 'Panier'}
      aria-current={segment === 'panier' ? 'page' : undefined}
      className="relative grid h-11 w-11 shrink-0 place-items-center transition-opacity hover:opacity-80"
    >
      <ShoppingCart className="h-6 w-6" />
      {cartCount > 0 && (
        <span className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-discount px-1 text-[10px] font-semibold text-white">
          {cartCount > 99 ? '99+' : cartCount}
        </span>
      )}
    </Link>
  );

  const menuButton = (
    <button
      ref={trigger}
      type="button"
      onClick={(event) => {
        setHost(event.currentTarget.closest<HTMLElement>('[data-theme]') ?? document.body);
        setExpanded(currentFamily);
        setOpenOn(here);
      }}
      aria-expanded={open}
      aria-haspopup="dialog"
      className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-button)] border border-current/25 px-3 text-sm font-semibold md:hidden"
    >
      <Menu className="h-5 w-5" />
      Menu
    </button>
  );

  const searchLink = (
    <Link
      href={shopHref(shopSearchPath(''))}
      aria-label="Rechercher un produit"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full transition-opacity hover:opacity-80"
    >
      <Search className="h-5 w-5" />
    </Link>
  );

  return (
    <header
      className={`sticky top-0 z-40 ${
        bar
          ? 'bg-[var(--brand)] text-[var(--on-brand)]'
          : 'border-b border-[var(--line)] bg-[var(--surface)]/95 text-[var(--ink)] backdrop-blur'
      }`}
    >
      {stacked ? (
        <div className="site-container grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 md:h-20">
          <div className="flex items-center">
            {menuButton}
            {whatsappButton}
          </div>
          <Link href={shopHref('/')} className="flex min-w-0 max-w-[60vw] items-center justify-center gap-3">
            {brand}
          </Link>
          <div className="flex items-center justify-end">{searchLink}{cartLink}</div>
        </div>
      ) : variant === 'app' ? (
        <div className="site-container flex h-14 items-center gap-2 px-4 md:h-20 md:gap-4">
          <Link href={shopHref('/')} className="mr-auto flex min-w-0 items-center gap-3 md:mr-0">
            {brand}
          </Link>
          {desktopNav}
          {whatsappButton}
          <div className="hidden md:block">{cartLink}</div>
          {searchLink}
          {menuButton}
        </div>
      ) : (
        <div className="site-container flex h-16 items-center gap-4 px-4 md:h-20">
          <Link href={shopHref('/')} className="flex min-w-0 items-center gap-3">
            {brand}
          </Link>
          {desktopNav}
          {whatsappButton}
          <div className="ml-auto flex items-center md:ml-0">{searchLink}{cartLink}</div>
          {menuButton}
        </div>
      )}
      {stacked && desktopNav}

      {open &&
        host &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={`Menu de ${name}`}
            className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-[var(--surface)] text-[var(--ink)]"
          >
            <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--line)] px-4">
              <span className="flex min-w-0 items-center gap-3">{brand}</span>
              <button
                type="button"
                data-autofocus
                onClick={close}
                aria-label="Fermer le menu"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--line)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                const text = String(new FormData(event.currentTarget).get('q') ?? '');
                setOpenOn(null);
                router.push(shopHref(shopSearchPath(text)));
              }}
              className="px-4 pt-4"
            >
              <label htmlFor={searchId} className="sr-only">Rechercher un produit</label>
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  id={searchId}
                  name="q"
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  placeholder="Rechercher un produit…"
                  className="h-12 w-full rounded-[var(--radius-button)] border border-[var(--line)] bg-[var(--surface)] pl-10 pr-3 text-base text-[var(--ink)] placeholder:text-[var(--ink-muted)]"
                />
              </div>
            </form>

            <nav aria-label="Pages de la boutique" className="flex-1 px-4 pt-2">
              <ul>
                {items.map((item, index) => (
                  <li key={`${item.label}-${item.href}`} className="border-b border-[var(--line)]">
                    {item.external ? (
                      <a
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-heading flex min-h-16 items-center justify-between text-2xl"
                      >
                        {item.label}
                        <span aria-hidden className="text-base text-[var(--ink-muted)]">↗</span>
                      </a>
                    ) : (
                      <Link
                        href={item.href}
                        onClick={() => setOpenOn(null)}
                        aria-current={item.active ? 'page' : undefined}
                        className="font-heading flex min-h-16 items-center justify-between text-2xl"
                      >
                        <span className="flex items-center gap-3">
                          <span
                            aria-hidden
                            className={`h-2 w-2 shrink-0 rounded-full ${item.active ? 'bg-[var(--brand)]' : 'bg-transparent'}`}
                          />
                          {item.label}
                        </span>
                        <span aria-hidden className="text-base text-[var(--ink-muted)]">→</span>
                      </Link>
                    )}
                    {index === categoriesAt && (
                      <ul aria-label={`Catégories de ${name}`} className="-mt-2 pb-3 pl-5">
                        {categories.map((family) => {
                          const isOpen = expanded === family.slug;
                          const panelId = `${searchId}-${family.slug}`;
                          return (
                            <li key={family.slug}>
                              <div className="flex items-center gap-1">
                                <Link
                                  href={shopHref(categoryPath(family.slug))}
                                  onClick={() => setOpenOn(null)}
                                  aria-current={currentCategory === family.slug ? 'page' : undefined}
                                  className={`flex min-h-11 flex-1 items-center justify-between gap-3 text-base ${
                                    currentCategory === family.slug ? 'font-semibold' : 'text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {family.name}
                                  <span className="text-sm tabular-nums text-[var(--ink-muted)]">{family.count}</span>
                                </Link>
                                {family.children.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setExpanded(isOpen ? null : family.slug)}
                                    aria-expanded={isOpen}
                                    aria-controls={panelId}
                                    aria-label={`${isOpen ? 'Masquer' : 'Afficher'} les catégories de ${family.name}`}
                                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full"
                                  >
                                    <ChevronDown
                                      aria-hidden
                                      className={`h-4 w-4 transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`}
                                    />
                                  </button>
                                ) : (
                                  <span aria-hidden className="w-11 shrink-0" />
                                )}
                              </div>
                              {family.children.length > 0 && (
                                <ul id={panelId} hidden={!isOpen} className="mb-2 ml-1 border-l border-[var(--line)] pl-4 pr-12">
                                  {family.children.map((child) => (
                                    <li key={child.slug}>
                                      <Link
                                        href={shopHref(categoryPath(child.slug))}
                                        onClick={() => setOpenOn(null)}
                                        aria-current={currentCategory === child.slug ? 'page' : undefined}
                                        className={`flex min-h-11 items-center justify-between gap-3 text-[15px] ${
                                          currentCategory === child.slug ? 'font-semibold' : 'text-[var(--ink-muted)]'
                                        }`}
                                      >
                                        {child.name}
                                        <span className="text-sm tabular-nums">{child.count}</span>
                                      </Link>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </nav>

            {(phone || whatsappHref) && (
              <div className="grid grid-cols-2 gap-3 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-8">
                {phone && (
                  <a
                    href={phone.href}
                    className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-button)] border border-[var(--line)] text-sm font-semibold ${
                      whatsappHref ? '' : 'col-span-2'
                    }`}
                  >
                    <Phone className="h-4 w-4" />
                    Appeler
                  </a>
                )}
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-button)] bg-[var(--brand)] text-sm font-semibold text-[var(--on-brand)] ${
                      phone ? '' : 'col-span-2'
                    }`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </a>
                )}
              </div>
            )}
          </div>,
          host,
        )}
    </header>
  );
};

export default ShopHeader;
