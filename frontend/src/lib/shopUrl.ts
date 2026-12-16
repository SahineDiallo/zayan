// src/lib/shopUrl.ts
//
// Adresses des sous-domaines de Zayan : le site de chaque boutique et
// l'espace des établissements (app.zayan-sn.com, voir plus bas).
//
// Adresse publique des boutiques : chaque boutique a son site sur son
// sous-domaine, https://{slug}.zayan-sn.com : ses pages (accueil, boutique,
// à propos, contact : voir SHOP_PAGES), ses fiches produit, son panier et sa
// commande. La connexion n'y est pas : elle se fait sur zayan-sn.com, ou sur
// app.zayan-sn.com quand l'espace des établissements y est servi.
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

// En local (localhost, zayan.localhost) : pas de certificat, http.
const PROTOCOL = ROOT_HOSTNAME === 'localhost' || ROOT_HOSTNAME.endsWith('.localhost') ? 'http' : 'https';

/**
 * Marketplace sur marketplace.{domaine} quand NEXT_PUBLIC_MARKETPLACE_SUBDOMAIN_ENABLED
 * vaut « true » (en plus de NEXT_PUBLIC_SHOP_ROOT_DOMAIN) : la racine
 * (zayan-sn.com) ne sert alors que la page de présentation, et toute autre
 * page y redirige vers la marketplace (voir proxy.ts). Sinon, la marketplace
 * reste à la racine.
 */
export const MARKETPLACE_SUBDOMAIN_ENABLED =
  SHOP_SUBDOMAINS_ENABLED && process.env.NEXT_PUBLIC_MARKETPLACE_SUBDOMAIN_ENABLED === 'true';
/** Sous-domaine de la marketplace, réservé (RESERVED_SUBDOMAINS). */
const MARKETPLACE_SUBDOMAIN = 'marketplace';
/** Adresse de la racine, sans barre finale (https://zayan-sn.com). null quand l'interrupteur des boutiques est coupé. */
export const HOME_URL = SHOP_SUBDOMAINS_ENABLED ? `${PROTOCOL}://${ROOT}` : null;
/**
 * Adresse du site principal, la marketplace, sans barre finale :
 * https://marketplace.zayan-sn.com, ou https://zayan-sn.com tant qu'elle est à
 * la racine. null quand l'interrupteur des boutiques est coupé : les liens
 * restent alors relatifs, comme avant, et aucune adresse complète n'est
 * produite (canonique, plan du site).
 */
export const MAIN_SITE_URL = MARKETPLACE_SUBDOMAIN_ENABLED ? `${PROTOCOL}://${MARKETPLACE_SUBDOMAIN}.${ROOT}` : HOME_URL;
/**
 * Lien « Vendre sur Zayan » de la marketplace, pour une personne non
 * connectée : la page de présentation à la racine quand la marketplace est sur
 * son sous-domaine, sinon le site des marchands.
 */
export const SELL_URL = MARKETPLACE_SUBDOMAIN_ENABLED ? `${HOME_URL}/` : 'https://marchands.zayan-sn.com';

/**
 * La marketplace (produits de toutes les boutiques) est-elle ouverte au
 * public ? Cachée le temps de redéfinir son modèle : ses pages renvoient vers
 * la page de présentation (proxy.ts, isMarketplaceOnlyPage), une fiche
 * produit vers le site de sa boutique, et aucun lien ne mène plus à elle.
 * Remettre à true pour la rouvrir.
 */
export const MARKETPLACE_PUBLIC: boolean = false;

/**
 * Accueil de Zayan pour un visiteur (logo, « Zayan » en pied de page, après
 * déconnexion) : la marketplace quand elle est publique, sinon la page de
 * présentation (zayan-sn.com/, ou /presentation tant que la marketplace est
 * à la racine).
 */
export const ZAYAN_HOME_URL = MARKETPLACE_PUBLIC
  ? mainSiteUrl('/')
  : MARKETPLACE_SUBDOMAIN_ENABLED ? `${HOME_URL}/` : `${HOME_URL ?? ''}/presentation`;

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
  'www', 'api', 'app', 'admin', 'administrateur', 'zayan', 'marchands', 'marchand', 'marketplace',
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
/** Adresse d'une boutique à montrer, sans protocole (« atelier-nafi.zayan-sn.com »). */
export function shopHostLabel(slug: string): string {
  return `${slug}.${ROOT_HOSTNAME || 'zayan-sn.com'}`;
}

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
 * Lien vers le site d'une boutique valable depuis n'importe quel hôte,
 * l'espace des établissements (app.) compris : complet dès que
 * l'interrupteur est actif, même pour un slug resté sur le site principal
 * (https://zayan-sn.com/boutiques/awa_x).
 */
export function shopLink(slug: string): string {
  return absoluteShopUrl(slug, '') ?? shopUrl(slug);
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

/** Pages qui affichent le contenu du panier : le panier, la commande et son suivi. */
const CART_PAGES = new Set(['panier', 'commander', 'commande']);

/**
 * Vrai pour le panier, la commande et son suivi, sur la marketplace
 * (/panier, /commande/…) comme dans le site d'une boutique, d'après les
 * segments de la route. Seules ces pages attendent la relecture du panier
 * avant de s'afficher (voir Providers.tsx) ; les autres sont rendues par le
 * serveur.
 */
export function isCartRoute(segments: string[]): boolean {
  return CART_PAGES.has(isShopSiteRoute(segments) ? segments[2] : segments[0]);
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

// ─── Espace des établissements ───────────────────────────────────────────────
//
// L'espace des établissements (app/vendeur : tableau de bord, caisse,
// commandes…) est servi sur app.zayan-sn.com quand
// NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED vaut « true » (en plus de
// NEXT_PUBLIC_SHOP_ROOT_DOMAIN) : app.zayan-sn.com/caisse affiche
// app/vendeur/caisse, et zayan-sn.com/vendeur/caisse y redirige. Ses pages
// d'entrée (connexion, création de la boutique) y sont aussi. Sinon, tout
// reste sur le site principal. Interrupteur à part de celui des boutiques :
// la connexion Google sur app.zayan-sn.com demande d'abord d'y déclarer cette
// adresse (console Google Cloud, voir deploy/SOUS-DOMAINES.md).
//
// Les pages de l'espace gardent leur nom de route, /vendeur/… (liens de
// vendorNav, comparaisons) ; ces fonctions le traduisent en adresse.

/** Vrai si l'espace des établissements est servi sur app.{domaine}. */
export const APP_SUBDOMAIN_ENABLED =
  SHOP_SUBDOMAINS_ENABLED && process.env.NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED === 'true';

/** Sous-domaine de l'espace, réservé (RESERVED_SUBDOMAINS) : aucune boutique ne peut le prendre. */
const APP_SUBDOMAIN = 'app';

const APP_URL = APP_SUBDOMAIN_ENABLED ? `${PROTOCOL}://${APP_SUBDOMAIN}.${ROOT}` : null;

/** /vendeur, /vendeur/caisse, /vendeur?x=1… */
const VENDOR_PATH = /^\/vendeur(?=$|[/?#])/;

/** Vrai pour une page de l'espace des établissements, désignée par sa route (/vendeur/…). */
export function isVendorPath(path: string): boolean {
  return VENDOR_PATH.test(path);
}

/**
 * Pages d'entrée de l'espace, servies sous leur propre nom sur app. (et non
 * comme app/vendeur/…) : connexion des propriétaires (Google), des employés
 * (numéro et mot de passe), création de la boutique.
 */
const APP_ENTRY_PAGES = new Set(['/connexion', '/connexion-employe', '/devenir-vendeur']);

// Espace livreur : servi sous son propre nom sur app., comme les pages d'entrée.
const DRIVER_PATH = /^\/livreur(?:\/|$)/;

/** Vrai pour une page d'entrée de l'espace (/connexion, /connexion?next=…, /devenir-vendeur…) ou de l'espace livreur. */
export function isAppEntryPath(path: string): boolean {
  const bare = path.split(/[?#]/, 1)[0];
  return APP_ENTRY_PAGES.has(bare) || DRIVER_PATH.test(bare);
}

/** Vrai pour une page servie sur app. quand l'espace y est : l'espace lui-même et ses pages d'entrée. */
export function isAppPath(path: string): boolean {
  return isVendorPath(path) || isAppEntryPath(path);
}

/** /vendeur → /, /vendeur/caisse → /caisse, /vendeur?x=1 → /?x=1. */
function withoutVendorPrefix(path: string): string {
  const rest = path.replace(VENDOR_PATH, '');
  return rest.startsWith('/') ? rest : `/${rest}`;
}

/**
 * Lien vers une page de l'espace ou l'une de ses pages d'entrée depuis le
 * reste du site (marketplace, inscription) : https://app.zayan-sn.com/caisse,
 * https://app.zayan-sn.com/connexion quand l'espace y est servi, sinon
 * /vendeur/caisse, /connexion. Toute autre adresse est rendue telle quelle.
 */
export function appUrl(path: string): string {
  if (!APP_URL || !isAppPath(path)) return path;
  return `${APP_URL}${isVendorPath(path) ? withoutVendorPrefix(path) : path}`;
}

/**
 * Lien vers n'importe quelle page, valable depuis app. comme depuis le site
 * principal : l'espace et ses pages d'entrée sur app. (appUrl), tout le reste
 * sur le site principal (/gestion → https://zayan-sn.com/gestion).
 */
export function pageUrl(path: string): string {
  return isAppPath(path) ? appUrl(path) : mainSiteUrl(path);
}

/**
 * Lien entre deux pages de l'espace (menu, boutons) : /caisse sur
 * app.zayan-sn.com, /vendeur/caisse sinon. L'espace n'est jamais affiché
 * ailleurs que sur app. quand il y est servi (le site principal y redirige).
 */
export function vendorHref(path: string): string {
  return APP_SUBDOMAIN_ENABLED && isVendorPath(path) ? withoutVendorPrefix(path) : path;
}

/**
 * Route de la page de l'espace affichée, d'après usePathname() (l'adresse
 * vue) : /caisse sur app.zayan-sn.com → /vendeur/caisse, à comparer aux
 * liens de vendorNav.
 */
export function vendorRoute(pathname: string): string {
  if (!APP_SUBDOMAIN_ENABLED || isVendorPath(pathname)) return pathname;
  return pathname === '/' ? '/vendeur' : `/vendeur${pathname}`;
}

export type HostKind =
  | { kind: 'home' }
  | { kind: 'main' }
  | { kind: 'app' }
  | { kind: 'shop'; slug: string }
  | { kind: 'unknown'; samePath?: boolean };

/**
 * Ce que sert un nom d'hôte : la page de présentation (zayan-sn.com et www.,
 * quand la marketplace est sur son sous-domaine), le site principal, c'est-à-dire
 * la marketplace (marketplace.zayan-sn.com, ou zayan-sn.com et www. tant
 * qu'elle est à la racine ; adresse IP, tout autre nom), l'espace des établissements (app.zayan-sn.com, s'il y
 * est servi), la vitrine d'une boutique (awa.zayan-sn.com) ou rien
 * (sous-domaine qui ne peut pas être une boutique : a.b.zayan-sn.com,
 * nom réservé, tiret bas). marketplace.zayan-sn.com, quand la marketplace est
 * encore à la racine, renvoie vers la même page à la racine (samePath) : un
 * retour en arrière ne casse aucun lien. Interrupteur des boutiques coupé :
 * toujours le site principal.
 */
export function classifyHost(rawHost: string | null | undefined): HostKind {
  if (!SHOP_SUBDOMAINS_ENABLED) return { kind: 'main' };
  const host = (rawHost ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (host === ROOT_HOSTNAME || host === `www.${ROOT_HOSTNAME}`) return { kind: MARKETPLACE_SUBDOMAIN_ENABLED ? 'home' : 'main' };
  if (host.endsWith(`.${ROOT_HOSTNAME}`)) {
    const label = host.slice(0, -(ROOT_HOSTNAME.length + 1));
    if (label === MARKETPLACE_SUBDOMAIN) return MARKETPLACE_SUBDOMAIN_ENABLED ? { kind: 'main' } : { kind: 'unknown', samePath: true };
    if (APP_SUBDOMAIN_ENABLED && label === APP_SUBDOMAIN) return { kind: 'app' };
    if (!label.includes('.') && isValidShopSubdomain(label)) return { kind: 'shop', slug: label };
    return { kind: 'unknown' };
  }
  return { kind: 'main' };
}
