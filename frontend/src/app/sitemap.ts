// app/sitemap.ts : /sitemap.xml, propre à chaque hôte.
//
// - zayan-sn.com : les pages publiques du site, puis les pages et les fiches
//   produit du site de chaque boutique publique, à son sous-domaine. Google
//   les accepte dans ce plan quand le domaine entier est vérifié dans la
//   Search Console (propriété « domaine » zayan-sn.com, voir
//   deploy/SOUS-DOMAINES.md).
// - awa.zayan-sn.com : les pages de son site (accueil, boutique, à propos,
//   contact) et ses fiches produit.
//
// Une fiche produit y figure à l'adresse du site de sa boutique, son adresse
// de référence ; zayan-sn.com/produits/… n'y est pas (elle renvoie à
// celle-là, voir app/produits/[slug]/page.tsx). Un plan est limité à 50 000
// adresses : au-delà, le découper avec generateSitemaps.
//
// Interrupteur des sous-domaines coupé : plan vide (adresses complètes
// inconnues, voir lib/shopUrl.ts), et robots.txt ne l'annonce pas.

import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getPublicProductSitemap, getPublicVendorSlugs, type SitemapProduct } from '@/src/lib/api';
import { MODULES } from '@/src/lib/presentationModules';
import {
  absoluteShopUrl, APP_SUBDOMAIN_ENABLED, MARKETPLACE_PUBLIC, classifyHost, HOME_URL, isAppEntryPath, mainSiteUrl, MAIN_SITE_URL, SHOP_PAGES,
} from '@/src/lib/shopUrl';
import { isMarketplaceOnlyPage } from '@/src/lib/marketplace/visibility';

// Sans les pages « bientôt disponible » (/meilleures-ventes, /creer-ensemble,
// /rafraichir-routine, /blog), non indexées tant qu'elles sont vides.
const PUBLIC_PAGES = [
  '/boutique', '/boutiques', '/gammes', '/devenir-vendeur',
  '/a-propos', '/contact', '/faq', '/livraison', '/retours', '/paiements',
  '/guide-tailles', '/services', '/carrieres', '/mentions-legales',
];

/** Pages du site d'une boutique : l'accueil d'abord. */
function shopPages(slug: string, homePriority: number): MetadataRoute.Sitemap {
  return SHOP_PAGES.flatMap((page) => {
    const url = absoluteShopUrl(slug, page.path);
    if (!url) return [];
    const home = page.path === '/';
    return [{ url, changeFrequency: home ? ('daily' as const) : ('weekly' as const), priority: home ? homePriority : homePriority * 0.6 }];
  });
}

/** Fiches produit, à l'adresse du site de leur boutique. */
function productPages(products: SitemapProduct[], priority: number): MetadataRoute.Sitemap {
  return products.flatMap((product) => {
    const url = absoluteShopUrl(product.vendor, `/produits/${product.slug}`);
    return url ? [{ url, lastModified: product.updated_at, changeFrequency: 'weekly' as const, priority }] : [];
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!MAIN_SITE_URL) return [];

  const requestHeaders = await headers();
  const target = classifyHost(requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host'));

  // Espace des établissements, sous-domaine inconnu : rien à indexer.
  if (target.kind === 'unknown' || target.kind === 'app') return [];
  // La racine, quand elle ne sert que la présentation.
  // Avec les pages des modules (app/presentation/fonctionnalites).
  if (target.kind === 'home') {
    return [
      { url: `${HOME_URL}/`, changeFrequency: 'weekly', priority: 1 },
      ...MODULES.map(({ slug }) => ({ url: `${HOME_URL}/fonctionnalites/${slug}`, changeFrequency: 'monthly' as const, priority: 0.7 })),
    ];
  }
  // Liste injoignable (API en panne) : le plan garde au moins les pages fixes.
  if (target.kind === 'shop') {
    const products = await getPublicProductSitemap(target.slug).catch(() => []);
    return [...shopPages(target.slug, 1), ...productPages(products, 0.8)];
  }

  const [slugs, products] = await Promise.all([
    getPublicVendorSlugs().catch(() => []),
    getPublicProductSitemap().catch(() => []),
  ]);
  return [
    // Marketplace cachée : ses pages redirigent, elles ne sont pas à indexer.
    ...(MARKETPLACE_PUBLIC ? [{ url: mainSiteUrl('/'), changeFrequency: 'daily' as const, priority: 1 }] : []),
    // /devenir-vendeur redirige vers app. (non indexé) quand l'espace y est servi.
    ...PUBLIC_PAGES.filter((path) => !(APP_SUBDOMAIN_ENABLED && isAppEntryPath(path)))
      .filter((path) => MARKETPLACE_PUBLIC || !isMarketplaceOnlyPage(path))
      .map((path) => ({ url: mainSiteUrl(path), changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...slugs.flatMap((slug) => shopPages(slug, 0.8)),
    ...productPages(products, 0.6),
  ];
}
