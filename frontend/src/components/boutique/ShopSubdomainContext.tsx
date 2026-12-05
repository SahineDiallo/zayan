'use client';

// Vitrine servie sur le sous-domaine de la boutique (awa.zayan-sn.com) ou sur
// le site principal (/boutiques/awa, quand les sous-domaines sont coupés ou le
// slug invalide). Sur le sous-domaine, les liens vers le reste de la
// marketplace (fiche produit, catalogue) visent directement zayan-sn.com, et
// l'ajout rapide au panier est remplacé par un lien vers la fiche produit :
// le panier est rangé dans le navigateur pour une seule adresse, un article
// ajouté ici n'apparaîtrait pas dans celui de zayan-sn.com.
//
// Hors d'une vitrine (catalogue /boutique, accueil…), le contexte vaut false :
// les composants partagés gardent leur comportement habituel.

import { createContext, useContext } from 'react';
import { mainSiteUrl } from '@/src/lib/shopUrl';

const OnShopSubdomainContext = createContext(false);

export const ShopSubdomainProvider = ({
  onSubdomain,
  children,
}: {
  onSubdomain: boolean;
  children: React.ReactNode;
}) => <OnShopSubdomainContext.Provider value={onSubdomain}>{children}</OnShopSubdomainContext.Provider>;

/** Vrai quand le composant est affiché dans une vitrine servie sur son sous-domaine. */
export const useOnShopSubdomain = () => useContext(OnShopSubdomainContext);

/**
 * Lien vers une page de la marketplace : relatif d'ordinaire, complet
 * (https://zayan-sn.com/…) depuis une vitrine servie sur son sous-domaine.
 */
export function useMarketplaceHref() {
  const onSubdomain = useOnShopSubdomain();
  return (path: string) => (onSubdomain ? mainSiteUrl(path) : path);
}
