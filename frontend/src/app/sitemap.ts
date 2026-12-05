// app/sitemap.ts : /sitemap.xml, propre à chaque hôte.
//
// - zayan-sn.com : les pages publiques du site et les pages du site de
//   chaque boutique publique, à son sous-domaine. Google les accepte dans ce
//   plan quand le domaine entier est vérifié dans la Search Console
//   (propriété « domaine » zayan-sn.com, voir deploy/SOUS-DOMAINES.md).
// - awa.zayan-sn.com : les pages de son site (accueil, boutique, à propos,
//   contact).
//
// Les fiches produit n'y sont pas encore : elles sont construites dans le
// navigateur, avec le titre générique du site, et gagneraient d'abord à être
// rendues par le serveur comme les pages des boutiques.
//
// Interrupteur des sous-domaines coupé : plan vide (adresses complètes
// inconnues, voir lib/shopUrl.ts), et robots.txt ne l'annonce pas.

import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getPublicVendorSlugs } from '@/src/lib/api';
import { absoluteShopUrl, classifyHost, mainSiteUrl, MAIN_SITE_URL, SHOP_PAGES } from '@/src/lib/shopUrl';

const PUBLIC_PAGES = [
  '/boutique', '/boutiques', '/meilleures-ventes', '/gammes', '/devenir-vendeur',
  '/a-propos', '/contact', '/faq', '/livraison', '/retours', '/paiements',
  '/guide-tailles', '/services', '/blog', '/carrieres', '/mentions-legales',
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

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!MAIN_SITE_URL) return [];

  const requestHeaders = await headers();
  const target = classifyHost(requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host'));

  if (target.kind === 'unknown') return [];
  if (target.kind === 'shop') return shopPages(target.slug, 1);

  // Liste des boutiques injoignable : le plan garde au moins les pages du site.
  const slugs = await getPublicVendorSlugs().catch(() => []);
  return [
    { url: mainSiteUrl('/'), changeFrequency: 'daily', priority: 1 },
    ...PUBLIC_PAGES.map((path) => ({ url: mainSiteUrl(path), changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...slugs.flatMap((slug) => shopPages(slug, 0.8)),
  ];
}
