// Redirection vers le site principal (307) d'un sous-domaine qui ne peut pas
// être une boutique (x.y.zayan-sn.com, nom réservé…). Appelé seulement par
// réécriture depuis src/proxy.ts, qui transmet la page de destination dans
// l'en-tête SHOP_REDIRECT_HEADER.
//
// Pourquoi pas directement dans proxy.ts : Next rend relative toute
// redirection du proxy vers sa propre adresse interne. En développement, le
// site principal est justement cette adresse (localhost:3000) : la
// redirection deviendrait « / » et le navigateur resterait sur le
// sous-domaine, en boucle. Les réponses d'un gestionnaire de route ne
// passent pas par cette normalisation : même comportement partout.

import { SHOP_REDIRECT_HEADER, mainSiteUrl } from '@/src/lib/shopUrl';

function redirectToMainSite(request: Request) {
  const path = request.headers.get(SHOP_REDIRECT_HEADER) ?? '/';
  // Toujours un chemin du site principal (« //autre-site.com » refusé).
  const safePath = path.startsWith('/') && !path.startsWith('//') ? path : '/';
  return new Response(null, {
    status: 307,
    headers: { Location: mainSiteUrl(safePath), 'Cache-Control': 'no-store' },
  });
}

export const GET = redirectToMainSite;
export const HEAD = redirectToMainSite;
