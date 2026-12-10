import {
  Banknote, Boxes, Contact, CreditCard, FileText, LayoutDashboard, Layers,
  MapPin, Package, Receipt, ShoppingBag, Store, Truck, Users, Wallet, Settings,
} from 'lucide-react';
import type { Vendor } from '@/src/hooks/useVendor';
import type { PlanFeatureKey } from '@/src/lib/planLimits';
import type { ToProcessKey } from '@/src/lib/nav/countBadge';

export type NavPermission = 'products' | 'orders' | 'settings' | 'storefront' | 'pos' | 'owner' | 'expenses' | null;

export interface NavItem {
  href: string;
  label: string;
  /** Pastille « à traiter » de la rubrique (GET /api/vendors/a-traiter/). */
  count?: ToProcessKey;
  icon: typeof LayoutDashboard;
  exact: boolean;
  permission: NavPermission;
  hideOnPosOnly?: boolean;
  /** Fonction de l'offre : sans elle, l'entrée reste avec un cadenas. */
  planFeature?: PlanFeatureKey;
}

export interface NavGroup {
  label: string | null; // null = ungrouped, rendered flat (Aperçu)
  items: NavItem[];
}

// Single source of truth for "what can this vendor/staff member see" — the
// sidebar (vendeur/layout.tsx) renders from this, and the staff login page
// uses the same list to redirect someone straight to the first section
// they actually have access to, instead of a dashboard full of locked links.
export const navGroups: NavGroup[] = [
  {
    label: null,
    items: [
      { href: '/vendeur', label: 'Aperçu', icon: LayoutDashboard, exact: true, permission: null },
    ],
  },
  {
    label: 'Catalogue',
    items: [
      { href: '/vendeur/produits', label: 'Produits', icon: Package, exact: false, permission: 'products' },
      { href: '/vendeur/gammes', label: 'Gammes', icon: Layers, exact: false, permission: 'products', hideOnPosOnly: true },
      { href: '/vendeur/inventaire', label: 'Inventaire', icon: Boxes, exact: false, permission: 'products', hideOnPosOnly: true, count: 'inventaire' },
      { href: '/vendeur/emplacements', label: 'Entrepôt', icon: MapPin, exact: false, permission: 'products', hideOnPosOnly: true },
    ],
  },
  {
    label: 'Ventes',
    items: [
      { href: '/vendeur/commandes', label: 'Commandes', icon: ShoppingBag, exact: false, permission: 'orders', count: 'commandes' },
      { href: '/vendeur/livraisons', label: 'Livraisons', icon: Truck, exact: false, permission: 'orders', count: 'livraisons' },
      { href: '/vendeur/ventes', label: 'Ventes', icon: Receipt, exact: false, permission: 'orders' },
      { href: '/vendeur/clients', label: 'Clients', icon: Contact, exact: false, permission: 'orders', planFeature: 'clients_page' },
      { href: '/vendeur/caisse', label: 'Caisse', icon: Wallet, exact: false, permission: 'pos', planFeature: 'pos' },
    ],
  },
  {
    label: 'Boutique',
    items: [
      { href: '/vendeur/boutique', label: 'Mon site', icon: Store, exact: false, permission: 'storefront', hideOnPosOnly: true },
      { href: '/vendeur/parametres', label: 'Paramètres', icon: Settings, exact: false, permission: 'settings' },
    ],
  },
  {
    label: 'Gestion',
    items: [
      { href: '/vendeur/equipe', label: 'Équipe', icon: Users, exact: false, permission: 'owner' },
      { href: '/vendeur/depenses', label: 'Dépenses', icon: Banknote, exact: false, permission: 'expenses', planFeature: 'expenses' },
      { href: '/vendeur/facturation', label: 'Facturation', icon: FileText, exact: false, permission: 'orders', planFeature: 'invoicing' },
      { href: '/vendeur/abonnement', label: 'Abonnement', icon: CreditCard, exact: false, permission: 'owner' },
    ],
  },
];

export const isNavItemVisible = (item: NavItem, vendor: Vendor): boolean => {
  if (item.hideOnPosOnly && vendor.plan_features.pos_only) return false;
  if (item.permission === null) return true;
  const perms = vendor.my_permissions;
  if (item.permission === 'owner') return perms?.is_owner ?? false;
  return perms?.[item.permission] ?? false;
};

/** Entrée visible mais hors de l'offre : affichée avec un cadenas. */
export const isNavItemLocked = (item: NavItem, vendor: Vendor): boolean =>
  Boolean(item.planFeature && !vendor.plan_features[item.planFeature]);

// The first section this vendor/staff member actually has access to, in the
// sidebar's own display order — e.g. a POS-only cashier lands on /vendeur/
// caisse, not a dashboard they can't do anything with. Falls back to
// /vendeur (Aperçu is permission: null, so it's always visible) if somehow
// nothing else matches, which should never actually happen in practice.
export const firstPermittedPath = (vendor: Vendor): string => {
  for (const group of navGroups) {
    for (const item of group.items) {
      if (isNavItemVisible(item, vendor) && !isNavItemLocked(item, vendor)) return item.href;
    }
  }
  return '/vendeur';
};

/**
 * Page où arrive un membre de l'équipe une fois connecté : celle qu'il
 * voulait ouvrir (`wanted`, route /vendeur/… ; venue du paramètre « next »)
 * s'il y a accès d'après le menu, sinon firstPermittedPath. Le tableau de
 * bord seul (/vendeur) n'est pas une demande précise : c'est la page par
 * défaut de l'espace.
 */
export const staffLandingPath = (vendor: Vendor, wanted: string | null): string => {
  const route = wanted?.split(/[?#]/, 1)[0];
  if (wanted && route && route !== '/vendeur') {
    const item = navGroups
      .flatMap((group) => group.items)
      .find((navItem) => !navItem.exact && (route === navItem.href || route.startsWith(`${navItem.href}/`)));
    if (item && isNavItemVisible(item, vendor)) return wanted;
  }
  return firstPermittedPath(vendor);
};
