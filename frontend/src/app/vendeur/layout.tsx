'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Boxes, LayoutDashboard, LogOut, Package, Settings, ShoppingBag, Store, Users } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';
import { useSession } from '@/src/hooks/useSession';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorOrders } from '@/src/hooks/useVendorOrders';

type NavPermission = 'products' | 'orders' | 'settings' | 'storefront' | 'owner' | null;

const navItems: { href: string; label: string; icon: typeof LayoutDashboard; exact: boolean; permission: NavPermission }[] = [
  { href: '/vendeur', label: 'Aperçu', icon: LayoutDashboard, exact: true, permission: null },
  { href: '/vendeur/parametres', label: 'Paramètres', icon: Settings, exact: false, permission: 'settings' },
  { href: '/vendeur/equipe', label: 'Équipe', icon: Users, exact: false, permission: 'owner' },
  { href: '/vendeur/boutique', label: 'Ma boutique', icon: Store, exact: false, permission: 'storefront' },
  { href: '/vendeur/produits', label: 'Produits', icon: Package, exact: false, permission: 'products' },
  { href: '/vendeur/inventaire', label: 'Inventaire', icon: Boxes, exact: false, permission: 'products' },
  { href: '/vendeur/commandes', label: 'Commandes', icon: ShoppingBag, exact: false, permission: 'orders' },
];

function playNotificationBeep() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // AudioContext unavailable/blocked — silently skip the sound, the badge still shows.
  }
}

const VendeurLayout = ({ children }: { children: React.ReactNode }) => {
  const { isLoading: sessionLoading, isAuthenticated, logout } = useSession();
  const { vendor, isLoading: vendorLoading } = useVendor();
  const { orders, isLoading: ordersLoading } = useVendorOrders();
  const pathname = usePathname();
  const router = useRouter();

  const [newOrderCount, setNewOrderCount] = useState(0);
  const seenOrderNumbers = useRef<Set<string> | null>(null);

  useEffect(() => {
    // Wait for the session AND the first real orders fetch to resolve before
    // ever touching seenOrderNumbers. useVendorOrders() only starts fetching
    // once isAuthenticated is confirmed true — while the session check
    // itself is still in flight, isAuthenticated is falsy and ordersLoading
    // reports false too (nothing to load yet), which looks identical to "no
    // orders exist". Seeding from that transient empty state, then seeing
    // the real orders land a moment later, would look like a burst of new
    // orders and fire a false alert.
    if (sessionLoading || !isAuthenticated || ordersLoading) return;
    if (!seenOrderNumbers.current) {
      seenOrderNumbers.current = new Set(orders.map((o) => o.order_number));
      return;
    }
    const unseen = orders.filter((o) => !seenOrderNumbers.current!.has(o.order_number));
    if (unseen.length > 0) {
      unseen.forEach((o) => seenOrderNumbers.current!.add(o.order_number));
      // Already looking at the list — it'll show up there; don't also nag
      // with a badge, but still cue the sound.
      if (pathname !== '/vendeur/commandes') {
        setNewOrderCount((c) => c + unseen.length);
      }
      playNotificationBeep();
    }
  }, [orders, ordersLoading, sessionLoading, isAuthenticated, pathname]);

  useEffect(() => {
    if (pathname === '/vendeur/commandes') setNewOrderCount(0);
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  if (sessionLoading || (isAuthenticated && vendorLoading)) {
    return (
      <>
        <PageHeader title="Tableau de bord vendeur" />
        <div className="container mx-auto px-4 py-16 text-center text-body">Chargement...</div>
      </>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <PageHeader title="Tableau de bord vendeur" />
        <div className="container mx-auto px-4 py-16 max-w-lg text-center">
          <p className="text-foreground mb-6">Vous devez être connecté pour accéder à votre tableau de bord.</p>
          <Link
            href="/connexion"
            className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px]"
          >
            Se connecter
          </Link>
        </div>
      </>
    );
  }

  if (!vendor) {
    return (
      <>
        <PageHeader title="Tableau de bord vendeur" />
        <div className="container mx-auto px-4 py-16 max-w-lg text-center">
          <p className="text-foreground mb-6">Vous n&apos;avez pas encore de boutique sur Zayan.</p>
          <Link
            href="/devenir-vendeur"
            className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px]"
          >
            Devenir vendeur
          </Link>
          <div className="mt-6">
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 text-sm font-medium text-body hover:text-foreground transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title={vendor.name} />

      <section className="py-8 md:py-10">
        <div className="site-container px-4 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-8">
          <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible border-b md:border-b-0 md:border-r border-[#e0e0e0] pb-2 md:pb-0 md:pr-4">
            {navItems.filter((item) => {
              if (item.permission === null) return true;
              const perms = vendor.my_permissions;
              if (item.permission === 'owner') return perms?.is_owner ?? false;
              return perms?.[item.permission] ?? false;
            }).map((item) => {
              const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
              const Icon = item.icon;
              const showBadge = item.href === '/vendeur/commandes' && newOrderCount > 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[5px] text-sm font-medium whitespace-nowrap transition-colors ${
                    active ? 'bg-primary/10 text-primary' : 'text-body hover:bg-[#f8f8f8] hover:text-foreground'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                  {showBadge && (
                    <span className="bg-discount text-white text-[10px] font-semibold rounded-full px-1.5 py-0.5 min-w-4.5 text-center">
                      {newOrderCount}
                    </span>
                  )}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-[5px] text-sm font-medium whitespace-nowrap text-body hover:bg-[#f8f8f8] hover:text-foreground transition-colors md:mt-4 md:pt-4 md:border-t md:border-[#e0e0e0]"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              Déconnexion
            </button>
          </nav>

          <div className="min-w-0">{children}</div>
        </div>
      </section>
    </>
  );
};

export default VendeurLayout;
