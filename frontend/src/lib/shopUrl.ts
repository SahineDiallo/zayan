// src/lib/shopUrl.ts
//
// Adresse publique des boutiques : chaque boutique a son site sur son
// sous-domaine, https://{slug}.zayan-sn.com : ses pages (accueil, boutique,
// à propos, contact : voir SHOP_PAGES), ses fiches produit, son panier et sa
// commande. La connexion et le compte client restent sur zayan-sn.com
// (connexion Google déclarée pour zayan-sn.com seulement).
//
// Interrupteur : NEXT_PUBLIC_SHOP_ROOT_DOMAIN (« zayan-sn.com » en production,
// « localhost:3000 » en développement). Vide, le site de chaque boutique est
// servi à /boutiques/{slug}. La variable est lue à la compilation (préfixe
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
 * En-tête interne posé par proxy.ts quand le site d'une boutique est servi
 * sur son sous-domaine (valeur : son slug). Toujours retiré de la requête du
 * visiteur avant d'être posé.
 */
export const SHOP_HOST_HEADER = 'x-zayan-boutique';

/**
 * En-tête interne posé par proxy.ts pour app/vers-site-principal : la page
 * du site principal où renvoyer le visiteur.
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
 * pas un nom réservé. Les slugs sont corrigés par
 * `manage.py verifier_sous_domaines --corriger` ; une boutique oubliée garde
 * son site à /boutiques/{slug}, sur le site principal.
 */
export function isValidShopSubdomain(slug: string): boolean {
  return SUBDOMAIN_RE.test(slug) && slug.slice(2, 4) !== '--' && !RESERVED_SUBDOMAINS.has(slug);
}

const hasSubdomain = (slug: string) => SHOP_SUBDOMAINS_ENABLED && isValidShopSubdomain(slug);

/**
 * Pages du site d'une boutique, dans l'ordre du menu. `segment` : nom du
 * dossier sous app/boutiques/[slug] (null pour l'accueil), qui sert à
 * reconnaître la page affichée.
 */
export const SHOP_PAGES = [
  { path: '/', label: 'Accueil', segment: null },
  { path: '/boutique', label: 'Boutique', segment: 'boutique' },
  { path: '/a-propos', label: 'À propos', segment: 'a-propos' },
  { path: '/contact', label: 'Contact', segment: 'contact' },
] as const;

/**
 * Lien vers le site d'une boutique, ou vers l'une de ses pages (path :
 * « /contact », « /boutique?categories=… ») : sur son sous-domaine
 * (https://awa.zayan-sn.com/contact) quand il est en service, sinon
 * /boutiques/awa/contact. Sans path, pas de barre finale.
 */
export function shopUrl(slug: string, path = ''): string {
  return shopHref(hasSubdomain(slug) ? `${PROTOCOL}://${slug}.${ROOT}` : `/boutiques/${slug}`, path);
}

/**
 * Adresse complète d'une page du site d'une boutique, pour l'adresse
 * canonique et le plan du site : https://awa.zayan-sn.com/ (accueil),
 * https://awa.zayan-sn.com/contact, ou https://zayan-sn.com/boutiques/awa_x/…
 * si le slug ne peut pas être un sous-domaine. null si l'interrupteur est
 * coupé.
 */
export function absoluteShopUrl(slug: string, path = '/'): string | null {
  if (!MAIN_SITE_URL) return null;
  if (hasSubdomain(slug)) return `${shopUrl(slug)}${path}`;
  return `${MAIN_SITE_URL}${shopHref(`/boutiques/${slug}`, path)}`;
}

/**
 * Lien vers une page du site d'une boutique à partir de l'adresse de ce site
 * (`base`) : « » sur son sous-domaine, « /boutiques/awa » sur le site
 * principal. shopHref('', '/contact') → /contact ;
 * shopHref('/boutiques/awa', '/') → /boutiques/awa ;
 * shopHref('/boutiques/awa', '/boutique?x=1') → /boutiques/awa/boutique?x=1.
 */
export function shopHref(base: string, path: string): string {
  if (!base) return path;
  if (path === '/' || path === '') return base;
  if (path.startsWith('/?') || path.startsWith('/#')) return `${base}${path.slice(1)}`;
  return `${base}${path}`;
}

/**
 * Vrai pour une page du site d'une boutique (app/boutiques/[slug]/…), d'après
 * les segments de la route (useSelectedLayoutSegments() à la racine) : ils
 * sont les mêmes côté serveur et navigateur, sur le sous-domaine (adresse vue
 * « /contact ») comme sur le site principal.
 */
export function isShopSiteRoute(segments: string[]): boolean {
  return segments[0] === 'boutiques' && segments.length >= 2;
}

/** Pages du site d'une boutique qui affichent le contenu du panier. */
const CART_PAGES = new Set(['panier', 'commander', 'commande']);

/**
 * Vrai pour une page du site d'une boutique rendue par le serveur sans
 * attendre la relecture du panier (accueil, catalogue, fiche produit…) : tout
 * sauf le panier, la commande et son suivi, qui attendent le panier comme
 * les pages de la marketplace (voir Providers.tsx).
 */
export function isShopContentRoute(segments: string[]): boolean {
  return isShopSiteRoute(segments) && !CART_PAGES.has(segments[2]);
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
