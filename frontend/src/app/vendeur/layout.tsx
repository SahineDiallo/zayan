'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, ChevronDown, Grid2x2, Lock, LogOut, Mail, Phone, Search, Settings, Store, Users, X } from 'lucide-react';
import { useSession } from '@/src/hooks/useSession';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorOrders } from '@/src/hooks/useVendorOrders';
import { Skeleton } from '@/src/components/ui/skeleton';
import { navGroups, isNavItemLocked, isNavItemVisible, type NavItem } from '@/src/lib/vendorNav';
import SubscriptionLockModal from '@/src/components/vendeur/SubscriptionLockModal';
import PlanUpgradePrompt from '@/src/components/vendeur/PlanUpgradePrompt';
import { ApiError } from '@/src/lib/apiClient';
import { isStaffSuspendedBody } from '@/src/lib/planLimits';
import { mainSiteUrl, shopLink, vendorHref, vendorRoute } from '@/src/lib/shopUrl';
import PwaSetup from '@/src/components/pwa/PwaSetup';
import InstallAppButton from '@/src/components/pwa/InstallAppButton';

const NAV_GROUPS_STORAGE_KEY = 'zayan-vendeur-nav-groups-open';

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

const PREVIEW_PATH = '/vendeur/boutique/apercu';

const VendeurSpace = ({ children }: { children: React.ReactNode }) => {
  const { user, isLoading: sessionLoading, isAuthenticated, logout } = useSession();
  const { vendor, isLoading: vendorLoading, error: vendorError } = useVendor();
  const { orders, isLoading: ordersLoading } = useVendorOrders();
  // Route de la page (/vendeur/caisse), aussi sur app.zayan-sn.com où l'adresse est /caisse.
  const pathname = vendorRoute(usePathname());
  const router = useRouter();
  // Aperçu de l'éditeur « Mon site », affiché dans un cadre de l'éditeur :
  // la page seule, sans le menu de l'espace ni l'alerte des commandes.
  const isPreview = pathname === PREVIEW_PATH;

  const [newOrderCount, setNewOrderCount] = useState(0);
  const seenOrderNumbers = useRef<Set<string> | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // Which sidebar groups are expanded. Starts empty (nothing expanded) so
  // there's no first-paint flash of every group open before localStorage/the
  // active-page check settles — that first effect below fills in the real
  // state (remembered choices, or the group containing the current page).
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const [groupsInitialized, setGroupsInitialized] = useState(false);

  useEffect(() => {
    let stored: string[] = [];
    try {
      const raw = window.localStorage.getItem(NAV_GROUPS_STORAGE_KEY);
      stored = raw ? JSON.parse(raw) : [];
    } catch {
      // localStorage unavailable/blocked (private mode, etc.) — fall back
      // to just auto-expanding the active group below.
    }
    const activeGroup = navGroups.find((g) =>
      g.items.some((item) => (item.exact ? pathname === item.href : pathname?.startsWith(item.href)))
    );
    const initial = new Set(stored);
    if (activeGroup?.label) initial.add(activeGroup.label);
    setOpenGroups(initial);
    setGroupsInitialized(true);
    // Only run once on mount — deliberately not reacting to pathname changes
    // after that, so navigating away from a group doesn't auto-collapse it
    // out from under the vendor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      try {
        window.localStorage.setItem(NAV_GROUPS_STORAGE_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // best-effort persistence only
      }
      return next;
    });
  };

  useEffect(() => {
    // Wait for the session AND the first real orders fetch to resolve before
    // ever touching seenOrderNumbers. useVendorOrders() only starts fetching
    // once isAuthenticated is confirmed true — while the session check
    // itself is still in flight, isAuthenticated is falsy and ordersLoading
    // reports false too (nothing to load yet), which looks identical to "no
    // orders exist". Seeding from that transient empty state, then seeing
    // the real orders land a moment later, would look like a burst of new
    // orders and fire a false alert.
    if (isPreview || sessionLoading || !isAuthenticated || ordersLoading) return;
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
  }, [orders, ordersLoading, sessionLoading, isAuthenticated, pathname, isPreview]);

  useEffect(() => {
    if (pathname === '/vendeur/commandes') setNewOrderCount(0);
  }, [pathname]);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    // Accueil du site principal (hors de app.zayan-sn.com, le cas échéant).
    router.push(mainSiteUrl('/'));
  };

  if (sessionLoading || (isAuthenticated && vendorLoading)) {
    if (isPreview) return <div className="min-h-screen bg-white" aria-busy="true" />;
    return (
      <div className="cockpit min-h-screen flex">
        <div className="hidden md:block w-64 shrink-0 border-r border-cockpit-outline-variant/40 bg-cockpit-surface-lowest p-4 space-y-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="flex-1 p-8 space-y-3">
          <Skeleton className="h-6 w-40 mb-4" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="cockpit min-h-screen flex items-center justify-center px-4">
        <div className="max-w-lg text-center">
          <p className="text-cockpit-on-surface mb-6 font-cockpit-body">
            Vous devez être connecté pour accéder à votre tableau de bord.
          </p>
          {/* Connexion sur le même hôte que l'espace (app. quand il y est),
              puis retour à cette page. */}
          <Link
            href={`/connexion?next=${encodeURIComponent(pathname)}`}
            className="inline-block bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-cockpit-on-primary text-sm font-semibold px-7 py-2.5 rounded-lg"
          >
            Se connecter
          </Link>
        </div>
      </div>
    );
  }

  // Employé dont la place est suspendue (offre de la boutique sans assez
  // de places) : /vendors/mine/ dit pourquoi, au lieu d'« aucune boutique ».
  const suspension = vendorError instanceof ApiError && isStaffSuspendedBody(vendorError.body) ? vendorError.body.detail : null;
  if (!vendor && suspension) {
    return (
      <div className="cockpit min-h-screen flex items-center justify-center px-4">
        <div className="max-w-lg text-center font-cockpit-body">
          <Lock className="mx-auto mb-4 h-6 w-6 text-cockpit-primary-container" aria-hidden />
          <p className="text-cockpit-on-surface mb-6">{suspension}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 text-sm font-medium text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Déconnexion
          </button>
        </div>
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="cockpit min-h-screen flex items-center justify-center px-4">
        <div className="max-w-lg text-center">
          <p className="text-cockpit-on-surface mb-6 font-cockpit-body">
            Vous n&apos;avez pas encore de boutique sur Zayan.
          </p>
          <Link
            href="/devenir-vendeur"
            className="inline-block bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-cockpit-on-primary text-sm font-semibold px-7 py-2.5 rounded-lg"
          >
            Devenir vendeur
          </Link>
          <div className="mt-6">
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 text-sm font-medium text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </div>
      </div>
    );
  }

  // PAST_DUE: the backend already locks every dashboard read/write for
  // this vendor (vendors.access.is_dashboard_locked) except /vendors/mine/
  // and the subscription endpoints themselves — this is the frontend's
  // reflection of that same rule: nothing else renders, no dismiss.
  if (vendor.subscription_status === 'PAST_DUE') {
    return <SubscriptionLockModal vendor={vendor} />;
  }

  if (isPreview) return <>{children}</>;

  const isItemVisible = (item: NavItem) => isNavItemVisible(item, vendor);
  const isItemLocked = (item: NavItem) => isNavItemLocked(item, vendor);
  const lockIcon = (
    <Lock className="w-3.5 h-3.5 shrink-0 ml-auto opacity-70" aria-label="Non inclus dans votre offre" />
  );
  const allVisibleItems = navGroups.flatMap((g) => g.items.filter(isItemVisible));
  // Bottom tab bar: a fixed, sensible quick-access set (mirrors the mockup's
  // Accueil/Caisse/Ventes/Dépenses/Plus), each shown only if the vendor
  // actually has access to it — "Plus" always opens the full nav sheet.
  const quickAccessHrefs = ['/vendeur', '/vendeur/caisse', '/vendeur/ventes', '/vendeur/depenses'];
  const quickAccessItems = quickAccessHrefs
    .map((href) => allVisibleItems.find((item) => item.href === href && !isItemLocked(item)))
    .filter((item): item is NavItem => Boolean(item));

  return (
    <div className="cockpit min-h-screen flex">
      {/* Sidebar */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col border-r border-cockpit-outline-variant/30 bg-cockpit-surface-lowest sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-5 h-16 shrink-0">
          {vendor.logo ? (
            <Image src={vendor.logo} alt={vendor.name} width={32} height={32} className="rounded-full object-cover shrink-0" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-cockpit-primary-container/15 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4 text-cockpit-primary-container" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-cockpit-display text-sm font-bold text-cockpit-on-surface truncate leading-tight">{vendor.name}</p>
            <p className="flex items-center gap-1 text-[11px] text-cockpit-on-surface-variant">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-cockpit-primary-container shrink-0" />
              Boutique {vendor.is_active ? 'en ligne' : 'désactivée'}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-2">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter(isItemVisible);
            if (visibleItems.length === 0) return null;

            const renderItem = (item: NavItem) => {
              const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
              const Icon = item.icon;
              const showBadge = item.href === '/vendeur/commandes' && newOrderCount > 0;
              const locked = isItemLocked(item);
              return (
                <Link
                  key={item.href}
                  href={vendorHref(item.href)}
                  data-locked={locked || undefined}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors font-cockpit-body ${
                    active
                      ? 'bg-cockpit-primary-container text-cockpit-on-primary'
                      : 'text-cockpit-on-surface-variant hover:bg-cockpit-surface-container hover:text-cockpit-on-surface'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                  {locked && lockIcon}
                  {showBadge && (
                    <span className="bg-cockpit-error text-white text-[10px] font-semibold rounded-full px-1.5 py-0.5 min-w-4.5 text-center ml-auto">
                      {newOrderCount}
                    </span>
                  )}
                </Link>
              );
            };

            // Ungrouped items (Aperçu) render flat, no header/toggle.
            if (!group.label) {
              return <div key="ungrouped" className="space-y-0.5 mb-1">{visibleItems.map(renderItem)}</div>;
            }

            const isOpen = groupsInitialized ? openGroups.has(group.label) : false;
            return (
              <div key={group.label} className="mb-1">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label as string)}
                  className="flex w-full items-center justify-between gap-2 px-3 pt-3 pb-1.5 text-[11px] font-cockpit-body font-bold uppercase tracking-[0.08em] text-cockpit-on-surface-variant/70 hover:text-cockpit-on-surface transition-colors"
                >
                  {group.label}
                  <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                {isOpen && <div className="space-y-0.5">{visibleItems.map(renderItem)}</div>}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-cockpit-outline-variant/30 space-y-2">
          <div className="rounded-lg bg-cockpit-surface-container px-3 py-2.5">
            <p className="text-[10px] font-cockpit-body font-bold uppercase tracking-wide text-cockpit-on-surface-variant/70">
              Plan actuel
            </p>
            <p className="text-sm font-semibold text-cockpit-primary-container font-cockpit-body">
              {vendor.plan_info.name}
              {vendor.subscription_status === 'TRIALING' && (
                <span className="ml-1.5 text-[11px] font-medium text-cockpit-on-surface-variant">
                  · essai {vendor.trial_days_left} j
                </span>
              )}
            </p>
          </div>
          <InstallAppButton
            className="flex w-full items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium font-cockpit-body whitespace-nowrap text-cockpit-primary-container hover:bg-cockpit-surface-container transition-colors"
            hintClassName="flex items-start gap-2.5 px-3 py-2 text-xs leading-snug font-cockpit-body text-cockpit-on-surface-variant"
          />
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium font-cockpit-body whitespace-nowrap text-cockpit-on-surface-variant hover:bg-cockpit-surface-container hover:text-cockpit-on-surface transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 shrink-0 flex items-center gap-4 border-b border-cockpit-outline-variant/30 bg-cockpit-surface-lowest/90 backdrop-blur px-4 md:px-6">
          <div className="md:hidden flex items-center gap-2 min-w-0">
            {vendor.logo ? (
              <Image src={vendor.logo} alt={vendor.name} width={28} height={28} className="rounded-full object-cover shrink-0" />
            ) : (
              <div className="w-7 h-7 rounded-full bg-cockpit-primary-container/15 flex items-center justify-center shrink-0">
                <Store className="w-3.5 h-3.5 text-cockpit-primary-container" />
              </div>
            )}
            <span className="font-cockpit-display text-sm font-bold text-cockpit-on-surface truncate">{vendor.name}</span>
          </div>
          <div className="hidden md:flex flex-1 max-w-md items-center gap-2 rounded-lg border border-cockpit-outline-variant/40 bg-cockpit-surface px-3 py-2">
            <Search className="w-4 h-4 text-cockpit-on-surface-variant shrink-0" />
            <input
              type="text"
              placeholder="Rechercher produit, commande, client..."
              className="w-full bg-transparent text-sm font-cockpit-body text-cockpit-on-surface placeholder:text-cockpit-on-surface-variant/70 outline-none"
            />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Link
              href={shopLink(vendor.slug)}
              target="_blank"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-cockpit-outline-variant/40 px-3 py-2 text-xs font-semibold font-cockpit-body text-cockpit-on-surface hover:bg-cockpit-surface-container transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              {vendor.name}
            </Link>
            <button
              type="button"
              className="relative w-9 h-9 rounded-full flex items-center justify-center text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-[18px] h-[18px]" />
              {newOrderCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cockpit-error" />
              )}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-label="Mon profil"
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-cockpit-surface-container transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-cockpit-primary flex items-center justify-center text-cockpit-on-primary text-xs font-bold shrink-0">
                  {(user?.first_name?.[0] ?? vendor.name[0] ?? '?').toUpperCase()}
                </div>
                <div className="hidden lg:block leading-tight text-left">
                  <p className="text-xs font-semibold text-cockpit-on-surface font-cockpit-body">
                    {user?.first_name || user?.last_name ? `${user.first_name} ${user.last_name}`.trim() : vendor.name}
                  </p>
                  <p className="text-[11px] text-cockpit-on-surface-variant font-cockpit-body">
                    {user?.role === 'VENDOR' ? 'Admin Boutique' : (user?.role ?? 'Admin Boutique')}
                  </p>
                </div>
              </button>

              {profileMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setProfileMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-2 w-72 bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 rounded-xl shadow-lg z-50 overflow-hidden">
                    <div className="p-4 border-b border-cockpit-outline-variant/20">
                      <p className="font-cockpit-display text-sm font-bold text-cockpit-on-surface">
                        {user?.first_name || user?.last_name ? `${user.first_name} ${user.last_name}`.trim() : vendor.name}
                      </p>
                      <p className="text-xs text-cockpit-on-surface-variant mt-0.5">{vendor.name}</p>
                    </div>
                    <div className="p-4 space-y-2.5">
                      {user?.email && (
                        <div className="flex items-start gap-2 text-xs text-cockpit-on-surface">
                          <Mail className="w-3.5 h-3.5 text-cockpit-on-surface-variant shrink-0 mt-0.5" />
                          <span className="break-all">{user.email}</span>
                        </div>
                      )}
                      {user?.phone && (
                        <div className="flex items-start gap-2 text-xs text-cockpit-on-surface">
                          <Phone className="w-3.5 h-3.5 text-cockpit-on-surface-variant shrink-0 mt-0.5" />
                          <span>{user.phone}</span>
                        </div>
                      )}
                      <div className="flex items-start gap-2 text-xs text-cockpit-on-surface">
                        <Users className="w-3.5 h-3.5 text-cockpit-on-surface-variant shrink-0 mt-0.5" />
                        <span>{user?.role === 'VENDOR' ? 'Vendeur' : (user?.role ?? '—')}</span>
                      </div>
                    </div>
                    <div className="border-t border-cockpit-outline-variant/20 p-1.5">
                      <Link
                        href={vendorHref('/vendeur/parametres')}
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium font-cockpit-body text-cockpit-on-surface-variant hover:bg-cockpit-surface-container hover:text-cockpit-on-surface transition-colors"
                      >
                        <Settings className="w-4 h-4" />
                        Paramètres
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium font-cockpit-body text-cockpit-on-surface-variant hover:bg-cockpit-surface-container hover:text-cockpit-on-surface transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Déconnexion
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 pb-20 md:p-8 md:pb-8">{children}</main>
        <PlanUpgradePrompt />
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 flex items-center justify-around h-16 bg-cockpit-surface-lowest/95 backdrop-blur border-t border-cockpit-outline-variant/30 pb-[env(safe-area-inset-bottom,0px)]">
        {quickAccessItems.map((item) => {
          const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={vendorHref(item.href)}
              className={`flex flex-col items-center justify-center gap-0.5 min-w-14 h-12 font-cockpit-body transition-colors ${
                active ? 'text-cockpit-primary-container' : 'text-cockpit-on-surface-variant'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className={`text-[10px] ${active ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 min-w-14 h-12 text-cockpit-on-surface-variant font-cockpit-body"
        >
          <Grid2x2 className="w-5 h-5" />
          <span className="text-[10px] font-medium">Plus</span>
        </button>
      </nav>

      {/* Mobile "Plus" full nav sheet */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl bg-cockpit-surface-lowest p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <div className="flex items-center justify-between mb-3">
              <span className="font-cockpit-display text-base font-bold text-cockpit-on-surface">Menu</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full flex items-center justify-center text-cockpit-on-surface-variant hover:bg-cockpit-surface-container"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {allVisibleItems.map((item) => {
                const active = item.exact ? pathname === item.href : pathname?.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={vendorHref(item.href)}
                    data-locked={isItemLocked(item) || undefined}
                    className={`relative flex flex-col items-center justify-center gap-1.5 rounded-lg py-3.5 px-2 text-center font-cockpit-body transition-colors ${
                      active
                        ? 'bg-cockpit-primary-container text-cockpit-on-primary'
                        : 'bg-cockpit-surface-container text-cockpit-on-surface-variant'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-xs font-medium leading-tight">{item.label}</span>
                    {isItemLocked(item) && (
                      <Lock className="absolute right-2 top-2 w-3 h-3 opacity-70" aria-label="Non inclus dans votre offre" />
                    )}
                  </Link>
                );
              })}
            </div>
            <InstallAppButton
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-cockpit-primary-container py-3 text-sm font-semibold font-cockpit-body text-cockpit-on-primary"
              hintClassName="mt-3 flex items-start gap-2 rounded-lg bg-cockpit-surface-container px-3 py-3 text-xs leading-snug font-cockpit-body text-cockpit-on-surface-variant"
            />
            <button
              type="button"
              onClick={handleLogout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-cockpit-outline-variant/40 py-3 text-sm font-medium font-cockpit-body text-cockpit-on-surface-variant"
            >
              <LogOut className="w-4 h-4" />
              Déconnexion
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// PwaSetup en dehors de VendeurSpace : l'espace reste installable quelle que
// soit la page affichée (chargement, connexion, boutique suspendue…).
const VendeurLayout = ({ children }: { children: React.ReactNode }) => (
  <>
    <PwaSetup />
    <VendeurSpace>{children}</VendeurSpace>
  </>
);

export default VendeurLayout;
