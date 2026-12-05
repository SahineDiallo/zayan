// src/proxy.ts
//
// Aiguillage par nom d'hôte (le « proxy » de Next 16, ex-middleware), actif
// seulement si NEXT_PUBLIC_SHOP_ROOT_DOMAIN est renseignée (voir
// lib/shopUrl.ts) :
//
//   awa.zayan-sn.com/              → vitrine de la boutique « awa »
//                                    (réécrite vers /boutiques/awa, adresse inchangée)
//   awa.zayan-sn.com/autre-page    → zayan-sn.com/autre-page (307)
//   zayan-sn.com/boutiques/awa     → awa.zayan-sn.com/ (308, permanente)
//   x.y.zayan-sn.com, api_x.…      → zayan-sn.com/ (307)
//
// Seule la vitrine vit sur le sous-domaine : l'en-tête et le pied de page
// gardent leurs liens relatifs (/panier, /produits/…), qui ramènent ici au
// site principal. /robots.txt et /sitemap.xml ne passent pas par ici : ils
// reconnaissent eux-mêmes l'hôte (app/robots.ts, app/sitemap.ts).

import { NextResponse, type NextRequest } from 'next/server';
import {
  SHOP_HOST_HEADER,
  SHOP_REDIRECT_HEADER,
  SHOP_SUBDOMAINS_ENABLED,
  classifyHost,
  isValidShopSubdomain,
  shopUrl,
} from './lib/shopUrl';

/** Ancienne adresse d'une vitrine : /boutiques/{slug}. */
const SHOP_PATH = /^\/boutiques\/([^/]+)\/?$/;

/** Gestionnaire qui renvoie vers le site principal (voir son fichier pour la raison). */
const TO_MAIN_SITE_ROUTE = '/vers-site-principal';

/**
 * Renvoie vers une page du site principal. Le navigateur suit la redirection
 * lors d'un chargement de page. Les requêtes en arrière-plan de Next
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

export function proxy(request: NextRequest) {
  if (!SHOP_SUBDOMAINS_ENABLED) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const target = classifyHost(request.headers.get('x-forwarded-host') ?? request.headers.get('host'));
  // En-têtes internes : jamais ceux envoyés par le visiteur.
  const headers = new Headers(request.headers);
  headers.delete(SHOP_HOST_HEADER);
  headers.delete(SHOP_REDIRECT_HEADER);

  if (target.kind === 'main') {
    // Une seule adresse par vitrine : l'ancienne (liens déjà partagés, pages
    // déjà indexées) mène au sous-domaine, mêmes paramètres. Les boutiques
    // dont le slug ne peut pas être un sous-domaine restent ici.
    const shop = SHOP_PATH.exec(pathname);
    if (shop && isValidShopSubdomain(shop[1]) && (request.method === 'GET' || request.method === 'HEAD')) {
      return NextResponse.redirect(`${shopUrl(shop[1])}/${search}`, 308);
    }
    return NextResponse.next({ request: { headers } });
  }

  if (target.kind === 'unknown') return toMainSite(request, headers, '/');

  if (pathname === '/') {
    const url = request.nextUrl.clone();
    url.pathname = `/boutiques/${target.slug}`;
    headers.set(SHOP_HOST_HEADER, target.slug);
    return NextResponse.rewrite(url, { request: { headers } });
  }

  // Autre page demandée sur le sous-domaine : elle est sur le site principal.
  return toMainSite(request, headers, `${pathname}${search}`);
}

export const config = {
  // Ni les fichiers de Next, ni l'API, ni les fichiers statiques (images de
  // public/, robots.txt, sitemap.xml, favicon.ico) : servis tels quels sur
  // tous les hôtes. Liste fermée d'extensions plutôt que « tout ce qui
  // contient un point », pour qu'aucune page ne passe à côté de l'aiguillage.
  matcher: ['/((?!_next/|api/|.*\\.(?:jpe?g|png|gif|svg|webp|avif|ico|txt|xml|webmanifest|json|js|css|map|woff2?)$).*)'],
};
