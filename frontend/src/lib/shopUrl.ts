// src/lib/shopUrl.ts
//
// Adresse publique des boutiques : chaque boutique a sa vitrine sur son
// sous-domaine, https://{slug}.zayan-sn.com. Les fiches produit, le panier et
// la commande restent sur zayan-sn.com (un seul panier, rangé dans le
// navigateur pour une seule adresse ; connexion Google et retour de paiement
// Wave déclarés pour zayan-sn.com seulement).
//
// Interrupteur : NEXT_PUBLIC_SHOP_ROOT_DOMAIN (« zayan-sn.com » en production,
// « localhost:3000 » en développement). Vide, rien ne change : les vitrines
// restent à /boutiques/{slug}. La variable est lue à la compilation (préfixe
// NEXT_PUBLIC_) : la changer demande de reconstruire le frontend.

const ROOT = (process.env.NEXT_PUBLIC_SHOP_ROOT_DOMAIN || '').trim().toLowerCase().replace(/\/+$/, '');

/** Vrai si les vitrines sont servies sur les sous-domaines. */
export const SHOP_SUBDOMAINS_ENABLED = ROOT !== '';

/** Nom de domaine racine, sans le port (« zayan-sn.com », « localhost »). */
const ROOT_HOSTNAME = ROOT.replace(/:\d+$/, '');

const PROTOCOL = ROOT_HOSTNAME === 'localhost' ? 'http' : 'https';

/**
 * Adresse du site principal, sans barre finale (https://zayan-sn.com). null
 * quand l'interrupteur est coupé : les liens restent alors relatifs, comme
 * avant, et aucune adresse complète n'est produite (canonique, plan du site).
 */
export const MAIN_SITE_URL = SHOP_SUBDOMAINS_ENABLED ? `${PROTOCOL}://${ROOT}` : null;

/**
 * En-tête interne posé par proxy.ts quand la vitrine est servie sur le
 * sous-domaine de la boutique (valeur : son slug). Toujours retiré de la
 * requête du visiteur avant d'être posé.
 */
export const SHOP_HOST_HEADER = 'x-zayan-boutique';

/**
 * En-tête interne posé par proxy.ts pour app/vers-site-principal : la page
 * du site principal où renvoyer le visiteur (« /panier?x=1 »).
 */
export const SHOP_REDIRECT_HEADER = 'x-zayan-vers';

// Même règle que vendors/subdomains.py côté Django : toute modification se
// fait aux deux endroits.
const RESERVED_SUBDOMAINS = new Set([
  'www', 'api', 'app', 'admin', 'administrateur', 'zayan', 'marchands', 'marchand',
  'boutique', 'boutiques', 'vendeur', 'vendeurs', 'gestion', 'compte',
  'static', 'media', 'cdn', 'assets', 'images',
  'mail', 'webmail', 'smtp', 'imap', 'pop', 'ftp', 'ns1', 'ns2', 'autodiscover',
  'blog', 'aide', 'support', 'contact', 'status', 'docs',
  'dev', 'test', 'staging', 'demo', 'localhost',
]);

const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Vrai si ce slug peut servir de sous-domaine : nom DNS valide (pas de tiret
 * bas), pas de « -- » en 3e et 4e position (noms internationalisés « xn-- »),
 * pas un nom réservé. Sinon la boutique garde /boutiques/{slug}.
 */
export function isValidShopSubdomain(slug: string): boolean {
  return SUBDOMAIN_RE.test(slug) && slug.slice(2, 4) !== '--' && !RESERVED_SUBDOMAINS.has(slug);
}

const hasSubdomain = (slug: string) => SHOP_SUBDOMAINS_ENABLED && isValidShopSubdomain(slug);

/**
 * Lien vers la vitrine d'une boutique : son sous-domaine
 * (https://awa.zayan-sn.com) quand il est en service, sinon /boutiques/{slug}.
 */
export function shopUrl(slug: string): string {
  return hasSubdomain(slug) ? `${PROTOCOL}://${slug}.${ROOT}` : `/boutiques/${slug}`;
}

/**
 * Adresse complète de la vitrine, pour l'adresse canonique et le plan du site :
 * https://awa.zayan-sn.com/, ou https://zayan-sn.com/boutiques/awa_x si le
 * slug ne peut pas être un sous-domaine. null si l'interrupteur est coupé.
 */
export function absoluteShopUrl(slug: string): string | null {
  if (!MAIN_SITE_URL) return null;
  return hasSubdomain(slug) ? `${shopUrl(slug)}/` : `${MAIN_SITE_URL}/boutiques/${slug}`;
}

/**
 * Lien vers une page du site principal : complet (https://zayan-sn.com/panier)
 * quand l'interrupteur est actif, pour pouvoir quitter un sous-domaine ;
 * relatif (/panier) sinon.
 */
export function mainSiteUrl(path: string): string {
  const absolutePath = path.startsWith('/') ? path : `/${path}`;
  return MAIN_SITE_URL ? `${MAIN_SITE_URL}${absolutePath}` : absolutePath;
}

export type HostKind = { kind: 'main' } | { kind: 'shop'; slug: string } | { kind: 'unknown' };

/**
 * Ce que sert un nom d'hôte : le site principal (zayan-sn.com, www., adresse
 * IP, tout autre nom), la vitrine d'une boutique (awa.zayan-sn.com) ou rien
 * (sous-domaine qui ne peut pas être une boutique : a.b.zayan-sn.com,
 * nom réservé, tiret bas). Interrupteur coupé : toujours le site principal.
 */
export function classifyHost(rawHost: string | null | undefined): HostKind {
  if (!SHOP_SUBDOMAINS_ENABLED) return { kind: 'main' };
  const host = (rawHost ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (host === ROOT_HOSTNAME || host === `www.${ROOT_HOSTNAME}`) return { kind: 'main' };
  if (host.endsWith(`.${ROOT_HOSTNAME}`)) {
    const label = host.slice(0, -(ROOT_HOSTNAME.length + 1));
    if (!label.includes('.') && isValidShopSubdomain(label)) return { kind: 'shop', slug: label };
    return { kind: 'unknown' };
  }
  return { kind: 'main' };
}
