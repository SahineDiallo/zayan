'use client';

// Barre d'onglets du thème Teranga, sur téléphone : Accueil, Boutique, Panier
// et Contact, fixée en bas de l'écran comme dans une application. Un espaceur
// de la même hauteur, rendu à sa place dans la page, garde le bas du pied de
// page visible au-dessus de la barre.

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { House, MessageCircle, ShoppingCart, Store } from 'lucide-react';
import { useShopHref } from './ShopSiteContext';
import { useCart, useCartRestored } from '@/src/hooks/useCart';

const TABS = [
  { label: 'Accueil', path: '/', icon: House, segments: [null] },
  { label: 'Boutique', path: '/boutique', icon: Store, segments: ['boutique', 'produits'] },
  { label: 'Panier', path: '/panier', icon: ShoppingCart, segments: ['panier'] },
  { label: 'Contact', path: '/contact', icon: MessageCircle, segments: ['contact'] },
] as const;

export default function TabBar() {
  const shopHref = useShopHref();
  const segment = useSelectedLayoutSegment();
  const { itemCount } = useCart();
  // Même règle que l'en-tête : le nombre n'apparaît qu'une fois le panier relu.
  const cartCount = useCartRestored() ? itemCount : 0;

  return (
    <>
      <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-bottom))] md:hidden" />
      <nav
        aria-label="Navigation de la boutique"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--line)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] text-[var(--ink-muted)] md:hidden"
      >
        <ul className="grid h-16 grid-cols-4">
          {TABS.map(({ label, path, icon: Icon, segments }) => {
            const active = (segments as readonly (string | null)[]).includes(segment);
            const cart = path === '/panier';
            return (
              <li key={path}>
                <Link
                  href={shopHref(path)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={cart && cartCount > 0 ? `Panier, ${cartCount} article${cartCount > 1 ? 's' : ''}` : undefined}
                  className={`flex h-full min-h-12 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                    active ? 'text-[var(--link)]' : 'hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="relative">
                    <Icon aria-hidden className="h-6 w-6" strokeWidth={active ? 2.25 : 1.75} />
                    {cart && cartCount > 0 && (
                      <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-discount px-1 text-[10px] font-semibold text-white">
                        {cartCount > 99 ? '99+' : cartCount}
                      </span>
                    )}
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
