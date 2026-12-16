// src/proxy.ts
//
// Aiguillage par nom d'hôte (le « proxy » de Next 16, ex-middleware), actif
// seulement si NEXT_PUBLIC_SHOP_ROOT_DOMAIN est renseignée (voir
// lib/shopUrl.ts) :
//
//   awa.zayan-sn.com/                → accueil du site de la boutique « awa »
//   awa.zayan-sn.com/contact         → sa page Contact (toute page : réécrite
//                                      vers /boutiques/awa/contact, adresse
//                                      inchangée ; page inconnue : 404 de la boutique)
//   zayan-sn.com/boutiques/awa/…     → awa.zayan-sn.com/… (308, permanente)
//   x.y.zayan-sn.com, api_x.…        → zayan-sn.com/ (307)
//
// Et, si NEXT_PUBLIC_APP_SUBDOMAIN_ENABLED vaut « true », l'espace des
// établissements (app/vendeur) :
//
//   app.zayan-sn.com/                → tableau de bord (app/vendeur)
//   app.zayan-sn.com/caisse          → app/vendeur/caisse (adresse inchangée)
//   app.zayan-sn.com/vendeur/caisse  → app.zayan-sn.com/caisse (308)
//   zayan-sn.com/vendeur/caisse      → app.zayan-sn.com/caisse (307)
//   app.zayan-sn.com/connexion       → app/connexion (aussi /connexion-employe,
//                                      /devenir-vendeur : pages d'entrée)
//   zayan-sn.com/connexion?next=…    → app.zayan-sn.com/connexion?next=… (307)
//
// Redirections temporaires vers app. : ces pages ne sont pas indexées, et
// une redirection permanente (308), gardée par les navigateurs, rendrait
// l'espace injoignable si l'on coupait l'interrupteur.
//
// Rien de l'espace n'est indexé : en-tête X-Robots-Tag sur app., robots.txt
// qui interdit tout (app/robots.ts).
//
// /robots.txt et /sitemap.xml ne passent pas par ici : ils reconnaissent
// eux-mêmes l'hôte (app/robots.ts, app/sitemap.ts).

// Et, si NEXT_PUBLIC_MARKETPLACE_SUBDOMAIN_ENABLED vaut « true », la
// marketplace sur son sous-domaine et la présentation à la racine :
//
//   zayan-sn.com/                    → la page de présentation (app/presentation,
//                                      adresse inchangée ; aussi www.)
//   zayan-sn.com/presentation        → zayan-sn.com/ (308)
//   zayan-sn.com/fonctionnalites/x   → la page du module x (app/presentation/
//                                      fonctionnalites/[module], adresse inchangée)
//   zayan-sn.com/presentation/fonctionnalites/x → zayan-sn.com/fonctionnalites/x (308)
//   zayan-sn.com/produits/x?y=1      → marketplace.zayan-sn.com/produits/x?y=1
//                                      (308, permanente : le référencement suit ;
//                                      toute page hors présentation et espace)
//   marketplace.zayan-sn.com/…       → ce que servait zayan-sn.com/… avant
//   marketplace.zayan-sn.com/presentation → zayan-sn.com/ (308)
//   marketplace.zayan-sn.com/fonctionnalites/x et /presentation/fonctionnalites/x
//                                    → zayan-sn.com/fonctionnalites/x (308)
//
// Interrupteur coupé, marketplace.zayan-sn.com/x renvoie vers zayan-sn.com/x
// (307) : les redirections permanentes gardées par les navigateurs mènent
// toujours à la bonne page après un retour en arrière.

import { NextResponse, type NextRequest } from 'next/server';
import {
  APP_SUBDOMAIN_ENABLED,
  HOME_URL,
  MARKETPLACE_PUBLIC,
  MARKETPLACE_SUBDOMAIN_ENABLED,
  SHOP_HOST_HEADER,
  SHOP_REDIRECT_HEADER,
  SHOP_SUBDOMAINS_ENABLED,
  appUrl,
  classifyHost,
  isAppEntryPath,
  isAppPath,
  isValidShopSubdomain,
  isVendorPath,
  mainSiteUrl,
  shopUrl,
  ZAYAN_HOME_URL,
} from './lib/shopUrl';
import { isMarketplaceOnlyPage } from './lib/marketplace/visibility';

/** Site d'une boutique sur le site principal : /boutiques/{slug}, /boutiques/{slug}/contact… */
const SHOP_PATH = /^\/boutiques\/([^/]+)(\/.*)?$/;

/** Gestionnaire qui renvoie vers le site principal (voir son fichier pour la raison). */
const TO_MAIN_SITE_ROUTE = '/vers-site-principal';

/** Route de la page de présentation, servie à la racine quand la marketplace est sur son sous-domaine. */
const PRESENTATION_ROUTE = '/presentation';
const FEATURES_ROUTE = '/fonctionnalites';
const PRESENTATION_FEATURES = `${PRESENTATION_ROUTE}${FEATURES_ROUTE}/`;

/** Adresse publique d'une page de module (sans /presentation), null si ce n'en est pas une. */
function featureAddress(pathname: string): string | null {
  if (pathname.startsWith(`${FEATURES_ROUTE}/`)) return pathname;
  if (pathname.startsWith(PRESENTATION_FEATURES)) return pathname.slice(PRESENTATION_ROUTE.length);
  return null;
}

/**
 * Renvoie vers une page du site principal (sous-domaine qui ne peut pas être
 * une boutique). Le navigateur suit la redirection lors d'un chargement de
 * page. Les requêtes en arrière-plan de Next
 * (navigation interne, préchargement d'un lien) échoueraient sur une
 * redirection vers une autre origine (blocage CORS, erreur en console) : elles
 * reçoivent une réponse vide, qui n'est pas du contenu Next, et Next recharge
 * alors l'adresse en entier. `Sec-Fetch-Mode` vaut « navigate » pour un
 * chargement de page ; Next retire du proxy ses propres en-têtes (RSC).
 */
function toMainSite(request: NextRequest, headers: Headers, path: string) {
  const mode = request.headers.get('sec-fetch-mode');
  if (mode && mode !== 'navigate') return new NextResponse(null, { status: 204 });

  const url = request.nextUrl.clone();
  url.pathname = TO_MAIN_SITE_ROUTE;
  url.search = '';
  headers.set(SHOP_REDIRECT_HEADER, path);
  return NextResponse.rewrite(url, { request: { headers } });
}

/**
 * Redirection vers un autre hôte : temporaire vers app.zayan-sn.com,
 * permanente vers la marketplace (status). Comme pour
 * toMainSite, les requêtes en arrière-plan de Next reçoivent une réponse
 * vide : Next recharge alors l'adresse en entier, et c'est ce chargement qui
 * est redirigé.
 */
function redirectToHost(request: NextRequest, url: string, status: 307 | 308 = 307) {
  const mode = request.headers.get('sec-fetch-mode');
  if (mode && mode !== 'navigate') return new NextResponse(null, { status: 204 });
  return NextResponse.redirect(url, status);
}

/** L'espace des établissements n'est pas à indexer. */
function noIndex(response: NextResponse) {
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

const isReadRequest = (request: NextRequest) => request.method === 'GET' || request.method === 'HEAD';

export function proxy(request: NextRequest) {
  if (!SHOP_SUBDOMAINS_ENABLED) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const target = classifyHost(request.headers.get('x-forwarded-host') ?? request.headers.get('host'));
  // En-têtes internes : jamais ceux envoyés par le visiteur.
  const headers = new Headers(request.headers);
  headers.delete(SHOP_HOST_HEADER);
  headers.delete(SHOP_REDIRECT_HEADER);

  if (target.kind === 'home') {
    if (pathname === '/') {
      const url = request.nextUrl.clone();
      url.pathname = PRESENTATION_ROUTE;
      return NextResponse.rewrite(url, { request: { headers } });
    }
    if (pathname === PRESENTATION_ROUTE) return NextResponse.redirect(`${HOME_URL}/${search}`, 308);
    // Pages des modules : /fonctionnalites/x sert /presentation/fonctionnalites/x,
    // dont l'adresse mène à la première (une seule adresse par page).
    if (pathname.startsWith(`${FEATURES_ROUTE}/`)) {
      const url = request.nextUrl.clone();
      url.pathname = `${PRESENTATION_ROUTE}${pathname}`;
      return NextResponse.rewrite(url, { request: { headers } });
    }
    if (pathname.startsWith(PRESENTATION_FEATURES) && isReadRequest(request)) {
      return NextResponse.redirect(`${HOME_URL}${featureAddress(pathname)}${search}`, 308);
    }
    if (pathname === FEATURES_ROUTE) return NextResponse.redirect(`${HOME_URL}/#fonctionnalites`, 308);
    // Image d'aperçu (/presentation/opengraph-image) et tout envoi (POST…) : servis ici.
    if (pathname.startsWith(`${PRESENTATION_ROUTE}/`) || !isReadRequest(request)) {
      return NextResponse.next({ request: { headers } });
    }
    if (isAppPath(pathname)) {
      return APP_SUBDOMAIN_ENABLED
        ? redirectToHost(request, `${appUrl(pathname)}${search}`)
        : redirectToHost(request, `${mainSiteUrl(pathname)}${search}`, 308);
    }
    const shop = SHOP_PATH.exec(pathname);
    if (shop && isValidShopSubdomain(shop[1])) {
      return NextResponse.redirect(`${shopUrl(shop[1])}${shop[2] || '/'}${search}`, 308);
    }
    // Marketplace cachée : sa page mènerait de nouveau ici, par un détour.
    if (!MARKETPLACE_PUBLIC && isMarketplaceOnlyPage(pathname)) return redirectToHost(request, ZAYAN_HOME_URL);
    return redirectToHost(request, `${mainSiteUrl(pathname)}${search}`, 308);
  }

  if (target.kind === 'main') {
    // Marketplace cachée : ses pages mènent à la présentation. Redirection
    // temporaire (307), qu'un navigateur ne garde pas : la marketplace pourra
    // rouvrir à la même adresse.
    if (!MARKETPLACE_PUBLIC && isMarketplaceOnlyPage(pathname) && isReadRequest(request)) {
      return redirectToHost(request, new URL(ZAYAN_HOME_URL, request.url).toString());
    }
    if (MARKETPLACE_SUBDOMAIN_ENABLED && pathname === PRESENTATION_ROUTE && isReadRequest(request)) {
      return redirectToHost(request, `${HOME_URL}/${search}`, 308);
    }
    const feature = featureAddress(pathname);
    if (MARKETPLACE_SUBDOMAIN_ENABLED && feature && isReadRequest(request)) {
      return redirectToHost(request, `${HOME_URL}${feature}${search}`, 308);
    }
    // L'espace des établissements et ses pages d'entrée sont sur
    // app.zayan-sn.com : même page, mêmes paramètres.
    if (APP_SUBDOMAIN_ENABLED && isAppPath(pathname) && isReadRequest(request)) {
      return redirectToHost(request, `${appUrl(pathname)}${search}`);
    }
    // Une seule adresse par page : l'ancienne (liens déjà partagés, pages
    // déjà indexées) mène au sous-domaine, même page, mêmes paramètres. Les
    // boutiques dont le slug ne peut pas être un sous-domaine restent ici.
    const shop = SHOP_PATH.exec(pathname);
    if (shop && isValidShopSubdomain(shop[1]) && isReadRequest(request)) {
      return NextResponse.redirect(`${shopUrl(shop[1])}${shop[2] || '/'}${search}`, 308);
    }
    return NextResponse.next({ request: { headers } });
  }

  if (target.kind === 'unknown') return toMainSite(request, headers, target.samePath ? `${pathname}${search}` : '/');

  if (target.kind === 'app') {
    // Adresse avec /vendeur (lien ancien ou oublié) : la même sans le préfixe.
    if (isVendorPath(pathname)) return noIndex(NextResponse.redirect(`${appUrl(pathname)}${search}`, 308));
    // Connexion, création de la boutique : servies sous leur propre nom.
    if (isAppEntryPath(pathname)) return noIndex(NextResponse.next({ request: { headers } }));
    const url = request.nextUrl.clone();
    url.pathname = `/vendeur${pathname === '/' ? '' : pathname}`;
    return noIndex(NextResponse.rewrite(url, { request: { headers } }));
  }

  // Sous-domaine d'une boutique : toutes les pages sont celles de son site
  // (app/boutiques/[slug]/…), paramètres conservés.
  const url = request.nextUrl.clone();
  url.pathname = `/boutiques/${target.slug}${pathname === '/' ? '' : pathname}`;
  headers.set(SHOP_HOST_HEADER, target.slug);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = {
  // Ni les fichiers de Next, ni l'API, ni les fichiers statiques (images de
  // public/, robots.txt, sitemap.xml, favicon.ico) : servis tels quels sur
  // tous les hôtes. Liste fermée d'extensions plutôt que « tout ce qui
  // contient un point », pour qu'aucune page ne passe à côté de l'aiguillage.
  matcher: ['/((?!_next/|api/|.*\\.(?:jpe?g|png|gif|svg|webp|avif|ico|txt|xml|webmanifest|json|js|css|map|woff2?)$).*)'],
};
