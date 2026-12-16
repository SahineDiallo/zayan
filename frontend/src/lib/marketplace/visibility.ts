// Marketplace cachée : quelles pages du site principal ne servent qu'à elle.
// Module sans dépendance, testé par Node (npm run test:storefront).

/**
 * Pages qui montrent les produits de toutes les boutiques : l'accueil de la
 * marketplace, son catalogue, la liste des boutiques, les meilleures ventes
 * et les gammes. Quand la marketplace est cachée (MARKETPLACE_PUBLIC dans
 * shopUrl.ts), proxy.ts les renvoie vers la page de présentation.
 *
 * Restent servis : le site d'une boutique (/boutiques/<slug>), le panier, la
 * commande, le compte client, la connexion et les pages d'information. Une
 * fiche produit (/produits/<slug>) renvoie elle-même vers le site de sa
 * boutique, seule à connaître la boutique du produit.
 */
const MARKETPLACE_ONLY = /^\/(?:|boutique|boutiques|meilleures-ventes|gammes(?:\/[^/]+)?)\/?$/;

export function isMarketplaceOnlyPage(pathname: string): boolean {
  return MARKETPLACE_ONLY.test(pathname);
}
