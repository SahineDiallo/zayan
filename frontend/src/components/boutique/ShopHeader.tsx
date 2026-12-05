'use client';

// En-tête du site d'une boutique : son logo et son nom, ses pages (accueil,
// boutique, à propos, contact), son WhatsApp et le panier. Sur téléphone, les
// pages sont dans un menu plein écran : fermeture par le bouton, Échap ou le
// choix d'une page ; le focus reste dans le menu tant qu'il est ouvert, puis
// revient au bouton.
//
// La page affichée est reconnue par le segment de la route sous
// app/boutiques/[slug] (et non par l'adresse, qui diffère entre le
// sous-domaine et le site principal).

import Image from 'next/image';
import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Menu, MessageCircle, Phone, ShoppingCart, X } from 'lucide-react';
import { useShopHref } from './ShopSiteContext';
import { useCart, useCartRestored } from '@/src/hooks/useCart';
import { SHOP_PAGES } from '@/src/lib/shopUrl';

export interface ShopHeaderProps {
  name: string;
  /** Logo à afficher (déjà vérifié), ou null. */
  logo: string | null;
  /** Numéro lisible et lien tel:, ou null. */
  phone: { label: string; href: string } | null;
  whatsappHref: string | null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const ShopHeader = ({ name, logo, phone, whatsappHref }: ShopHeaderProps) => {
  const shopHref = useShopHref();
  const segment = useSelectedLayoutSegment();
  const { itemCount } = useCart();
  // La page est rendue par le serveur, panier encore vide : le nombre
  // d'articles n'apparaît qu'une fois le panier relu (voir useCartRestored).
  const cartCount = useCartRestored() ? itemCount : 0;
  const here = segment ?? '';
  // Ouvert sur une page donnée : changer de page (lien, retour arrière) le
  // ferme sans effet à synchroniser.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === here;
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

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
      <span className="truncate text-lg font-bold text-foreground md:text-xl">{name}</span>
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-[#eee] bg-white/95 backdrop-blur">
      <div className="site-container flex h-16 items-center gap-4 px-4 md:h-20">
        <Link href={shopHref('/')} className="flex min-w-0 items-center gap-3">
          {brand}
        </Link>

        <nav aria-label="Pages de la boutique" className="ml-auto hidden md:block">
          <ul className="flex items-center gap-1">
            {SHOP_PAGES.map((page) => {
              const active = page.segment === segment;
              return (
                <li key={page.path}>
                  <Link
                    href={shopHref(page.path)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex min-h-11 items-center px-3 text-sm font-semibold transition-colors ${
                      active ? 'text-primary' : 'text-foreground hover:text-primary'
                    }`}
                  >
                    {page.label}
                    {active && <span aria-hidden className="absolute inset-x-3 bottom-1.5 h-0.5 rounded-full bg-primary" />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {whatsappHref && (
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden shrink-0 items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark md:inline-flex"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>
        )}

        <Link
          href={shopHref('/panier')}
          aria-label={cartCount > 0 ? `Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}` : 'Panier'}
          aria-current={segment === 'panier' ? 'page' : undefined}
          className="relative ml-auto grid h-11 w-11 shrink-0 place-items-center text-foreground transition-colors hover:text-primary md:ml-0"
        >
          <ShoppingCart className="h-6 w-6" />
          {cartCount > 0 && (
            <span className="absolute right-0 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-discount px-1 text-[10px] font-semibold text-white">
              {cartCount > 99 ? '99+' : cartCount}
            </span>
          )}
        </Link>

        <button
          ref={trigger}
          type="button"
          onClick={() => setOpenOn(here)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-[#e0e0e0] px-3 text-sm font-semibold text-foreground md:hidden"
        >
          <Menu className="h-5 w-5" />
          Menu
        </button>
      </div>

      {open &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={`Menu de ${name}`}
            className="fixed inset-0 z-[60] flex flex-col overflow-y-auto bg-white"
          >
            <div className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#eee] px-4">
              <span className="flex min-w-0 items-center gap-3">{brand}</span>
              <button
                type="button"
                data-autofocus
                onClick={close}
                aria-label="Fermer le menu"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#e0e0e0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav aria-label="Pages de la boutique" className="flex-1 px-4 pt-4">
              <ul>
                {SHOP_PAGES.map((page) => {
                  const active = page.segment === segment;
                  return (
                    <li key={page.path} className="border-b border-[#f0f0f0]">
                      <Link
                        href={shopHref(page.path)}
                        onClick={() => setOpenOn(null)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-16 items-center justify-between text-2xl font-bold ${
                          active ? 'text-primary' : 'text-foreground'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            aria-hidden
                            className={`h-2 w-2 shrink-0 rounded-full ${active ? 'bg-primary' : 'bg-transparent'}`}
                          />
                          {page.label}
                        </span>
                        <span aria-hidden className="text-base text-body">
                          →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {(phone || whatsappHref) && (
              <div className="grid grid-cols-2 gap-3 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-8">
                {phone && (
                  <a
                    href={phone.href}
                    className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-[#e0e0e0] text-sm font-semibold text-foreground ${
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
                    className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary text-sm font-semibold text-white ${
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
          document.body,
        )}
    </header>
  );
};

export default ShopHeader;
