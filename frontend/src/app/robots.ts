// app/robots.ts : /robots.txt, propre à chaque hôte.
//
// - zayan-sn.com : tout est indexable sauf les espaces privés (marchand,
//   administration, compte, panier, commande, connexion) ; annonce le plan
//   du site, qui liste aussi les pages des boutiques.
// - awa.zayan-sn.com : le site de la boutique est indexable, sauf son panier
//   et ses commandes ; annonce son propre plan.
// - app.zayan-sn.com (espace des établissements) et sous-domaine qui ne
//   peut pas être une boutique : rien n'est indexable.
//
// Interrupteur des sous-domaines coupé : pas de plan du site annoncé (ses
// adresses complètes ne sont pas connues, voir lib/shopUrl.ts).

import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { classifyHost, HOME_URL, mainSiteUrl, MAIN_SITE_URL, shopUrl } from '@/src/lib/shopUrl';

const PRIVATE_PATHS = ['/vendeur', '/gestion', '/compte', '/panier', '/commande', '/connexion'];
// « /commande » couvre aussi /commander (règle par préfixe).
const SHOP_PRIVATE_PATHS = ['/panier', '/commande'];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const requestHeaders = await headers();
  const target = classifyHost(requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host'));

  if (target.kind === 'unknown' || target.kind === 'app') return { rules: { userAgent: '*', disallow: '/' } };
  // La racine, quand elle ne sert que la présentation.
  if (target.kind === 'home') return { rules: { userAgent: '*', allow: '/' }, sitemap: `${HOME_URL}/sitemap.xml` };
  if (target.kind === 'shop') {
    return {
      rules: { userAgent: '*', allow: '/', disallow: SHOP_PRIVATE_PATHS },
      sitemap: `${shopUrl(target.slug)}/sitemap.xml`,
    };
  }
  return {
    rules: { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
    sitemap: MAIN_SITE_URL ? mainSiteUrl('/sitemap.xml') : undefined,
  };
}
