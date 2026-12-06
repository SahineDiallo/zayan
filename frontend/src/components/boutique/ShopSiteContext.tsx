'use client';

// Le site d'une boutique (app/boutiques/[slug]) et son adresse : sur son
// sous-domaine (awa.zayan-sn.com, base « ») ou sur le site principal
// (/boutiques/awa, quand les sous-domaines sont coupés ou le slug invalide).
// Posé par app/boutiques/[slug]/layout.tsx pour toutes ses pages.
//
// - Liens entre les pages propres au site (accueil, à propos, contact) :
//   useShopHref() ou <ShopLink>, qui ajoutent la base.
// - Liens des composants partagés avec la marketplace (cartes produit, fiche
//   produit, panier, commande) : useSiteHref(). Dans le site d'une boutique,
//   ces pages existent aussi (/produits/…, /panier, /commander, /commande/…,
//   /boutique) : le lien y reste. Les autres pages de la marketplace
//   (compte, mentions légales…) restent sur zayan-sn.com ; la connexion y
//   redirige vers app.zayan-sn.com quand l'espace des établissements y est.
//
// Le panier est rangé dans le navigateur pour une seule adresse : celui du
// sous-domaine d'une boutique ne contient que ses produits, celui de
// zayan-sn.com reste à part.
//
// Hors du site d'une boutique, le contexte vaut null : les composants
// partagés gardent leur comportement habituel.

import Link from 'next/link';
import { createContext, useContext, type ComponentProps } from 'react';
import { mainSiteUrl, shopHref } from '@/src/lib/shopUrl';
import { linkTarget } from '@/src/lib/storefront/links';
import type { ResolvedLink } from '@/src/lib/storefront/types';

interface ShopSite {
  /** Slug de la boutique. */
  slug: string;
  /** Adresse du site de la boutique : « » sur son sous-domaine, « /boutiques/awa » sinon. */
  base: string;
  onSubdomain: boolean;
  /** Lien WhatsApp de la boutique, ou null (liens « WhatsApp » des sections). */
  whatsappHref: string | null;
}

const ShopSiteContext = createContext<ShopSite | null>(null);

export const ShopSiteProvider = ({
  slug,
  onSubdomain,
  whatsappHref = null,
  children,
}: {
  slug: string;
  onSubdomain: boolean;
  whatsappHref?: string | null;
  children: React.ReactNode;
}) => (
  <ShopSiteContext.Provider
    value={{ slug, onSubdomain, whatsappHref, base: onSubdomain ? '' : `/boutiques/${slug}` }}
  >
    {children}
  </ShopSiteContext.Provider>
);

/** Le site de boutique où le composant est affiché, ou null hors d'un site de boutique. */
export const useShopSite = () => useContext(ShopSiteContext);

/** Lien vers une page du site de la boutique (« / », « /contact », « /boutique?categories=… »). */
export function useShopHref() {
  const base = useShopSite()?.base ?? '';
  return (path: string) => shopHref(base, path);
}

/** Pages de la marketplace qui existent aussi dans le site d'une boutique. */
const SHARED_PAGE = /^\/(?:$|[?#]|boutique(?:$|[?#])|produits\/|panier(?:$|[?#])|commander(?:$|[?#])|commande\/)/;

/**
 * Lien d'un composant partagé entre la marketplace et le site des boutiques :
 * inchangé sur la marketplace ; dans le site d'une boutique, vers sa propre
 * page quand elle existe (fiche produit, panier, commande, catalogue,
 * accueil), sinon vers zayan-sn.com.
 */
export function useSiteHref() {
  const site = useShopSite();
  return (path: string) => {
    if (!site) return path;
    if (SHARED_PAGE.test(path)) return shopHref(site.base, path);
    return site.onSubdomain ? mainSiteUrl(path) : path;
  };
}

/** <Link> vers une page du site de la boutique, utilisable dans un composant serveur. */
export function ShopLink({ href, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const shopHrefFor = useShopHref();
  return <Link href={shopHrefFor(href)} {...props} />;
}

/**
 * Adresse d'un lien du document de l'accueil (menu, boutons, barre
 * d'annonce), ou null si sa cible n'existe plus. `external` : à ouvrir dans
 * un nouvel onglet.
 */
export function useLinkHref() {
  const site = useShopSite();
  const shopHrefFor = useShopHref();
  const siteHref = useSiteHref();
  return (link: ResolvedLink | null | undefined): { href: string; external: boolean } | null => {
    const target = link ? linkTarget(link) : null;
    if (!target) return null;
    if (target.scope === 'shop') return { href: shopHrefFor(target.path), external: false };
    if (target.scope === 'site') return { href: siteHref(target.path), external: false };
    if (target.scope === 'external') return { href: target.url, external: true };
    return site?.whatsappHref ? { href: site.whatsappHref, external: true } : null;
  };
}
