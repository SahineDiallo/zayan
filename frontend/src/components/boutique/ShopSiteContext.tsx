'use client';

// Le site d'une boutique (app/boutiques/[slug]) et son adresse : sur son
// sous-domaine (awa.zayan-sn.com, base « ») ou sur le site principal
// (/boutiques/awa, quand les sous-domaines sont coupés ou le slug invalide).
// Posé par app/boutiques/[slug]/layout.tsx pour toutes ses pages.
//
// - Liens entre les pages du site : useShopHref() ou <ShopLink>, qui ajoutent
//   la base.
// - Liens vers la marketplace (fiche produit, catalogue général) :
//   useMarketplaceHref(), complets (https://zayan-sn.com/…) depuis le
//   sous-domaine.
// - Pas d'ajout rapide au panier dans le site d'une boutique (useShopSite()
//   non nul) : son en-tête n'a pas de panier, et sur le sous-domaine le panier
//   serait distinct de celui de zayan-sn.com (rangé dans le navigateur pour
//   une seule adresse). Les cartes mènent à la fiche produit.
//
// Hors du site d'une boutique, le contexte vaut null : les composants
// partagés (ShopProductCard…) gardent leur comportement habituel.

import Link from 'next/link';
import { createContext, useContext, type ComponentProps } from 'react';
import { mainSiteUrl, shopHref } from '@/src/lib/shopUrl';

interface ShopSite {
  /** Adresse du site de la boutique : « » sur son sous-domaine, « /boutiques/awa » sinon. */
  base: string;
  onSubdomain: boolean;
}

const ShopSiteContext = createContext<ShopSite | null>(null);

export const ShopSiteProvider = ({ base, onSubdomain, children }: ShopSite & { children: React.ReactNode }) => (
  <ShopSiteContext.Provider value={{ base, onSubdomain }}>{children}</ShopSiteContext.Provider>
);

/** Le site de boutique où le composant est affiché, ou null hors d'un site de boutique. */
export const useShopSite = () => useContext(ShopSiteContext);

/** Lien vers une page du site de la boutique (« / », « /contact », « /boutique?categories=… »). */
export function useShopHref() {
  const base = useShopSite()?.base ?? '';
  return (path: string) => shopHref(base, path);
}

/**
 * Lien vers une page de la marketplace : relatif d'ordinaire, complet
 * (https://zayan-sn.com/…) depuis le sous-domaine d'une boutique.
 */
export function useMarketplaceHref() {
  const onSubdomain = useShopSite()?.onSubdomain ?? false;
  return (path: string) => (onSubdomain ? mainSiteUrl(path) : path);
}

/** <Link> vers une page du site de la boutique, utilisable dans un composant serveur. */
export function ShopLink({ href, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const shopHrefFor = useShopHref();
  return <Link href={shopHrefFor(href)} {...props} />;
}
