// Service worker de l'espace boutique (application installable).
// Enregistré par l'espace seul, en production (components/pwa/PwaSetup).
// - Pages : toujours le réseau ; sans connexion, la page « Pas de connexion ».
//   Aucune page n'est gardée : elles montrent les données de la boutique.
// - Fichiers de /_next/static/ (noms uniques à chaque build) : gardés en cache.
// - API, envois (POST…) et autres fichiers : jamais touchés.
// - Notifications push : affichées, et la cloche de l’onglet ouvert prévenue (fin du fichier).
const CACHE = 'zayan-espace-v1';
const MAX_FICHIERS = 300;

const PAGE_HORS_LIGNE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#9B0762">
<title>Pas de connexion · Zayan</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; box-sizing: border-box;
         font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1f1a1d; background: #fff; }
  main { max-width: 22rem; text-align: center; }
  img { width: 64px; height: 64px; }
  h1 { font-size: 1.375rem; margin: 16px 0 8px; }
  p { margin: 0 0 24px; line-height: 1.5; color: #5c5459; }
  button { font: inherit; font-weight: 600; color: #fff; background: #9B0762; border: 0; border-radius: 10px;
           padding: 12px 28px; cursor: pointer; }
  button:focus-visible { outline: 3px solid #9B0762; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <img src="/icons/espace-192.png" alt="">
  <h1>Pas de connexion</h1>
  <p>Votre appareil n’est pas connecté à Internet. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez.</p>
  <button type="button" onclick="location.reload()">Réessayer</button>
</main>
<script>addEventListener('online', () => location.reload());</script>
</body>
</html>`;

self.addEventListener('install', (event) => {
  // L'icône de la page hors ligne doit être là sans réseau.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/icons/espace-192.png')));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((nom) => nom !== CACHE).map((nom) => caches.delete(nom))))
      .then(() => self.clients.claim()),
  );
});

function horsLigne() {
  return new Response(PAGE_HORS_LIGNE, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function depuisLeCache(request) {
  const cache = await caches.open(CACHE);
  const garde = await cache.match(request);
  if (garde) return garde;
  const reponse = await fetch(request);
  if (reponse.ok) {
    await cache.put(request, reponse.clone());
    // Les builds successifs ajoutent des fichiers : on oublie les plus anciens.
    const cles = (await cache.keys()).filter((cle) => new URL(cle.url).pathname.startsWith('/_next/static/'));
    await Promise.all(cles.slice(0, Math.max(0, cles.length - MAX_FICHIERS)).map((cle) => cache.delete(cle)));
  }
  return reponse;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(horsLigne));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next/static/') || url.pathname === '/icons/espace-192.png') {
    event.respondWith(depuisLeCache(request));
  }
});

// --- Notifications push (vendors/webpush.py) ---------------------------------
// Le contenu arrive chiffré ; le navigateur le déchiffre avant cet événement.

// Les liens sont des chemins /vendeur/... ; sur app.zayan-sn.com l'espace est à la racine.
function lienEspace(chemin) {
  const portee = new URL(self.registration.scope);
  let cible = chemin || '/vendeur';
  if (portee.pathname === '/' && cible.startsWith('/vendeur')) cible = cible.slice('/vendeur'.length) || '/';
  return new URL(cible, portee.origin).href;
}

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    Promise.all([
      // Son et vibration : ceux des réglages de notification du téléphone.
      self.registration.showNotification(data.title || 'Zayan', {
        body: data.body || '',
        tag: data.tag,
        renotify: Boolean(data.tag),
        icon: '/icons/espace-192.png',
        badge: '/icons/badge-96.png',
        vibrate: [180, 80, 180],
        lang: 'fr',
        data: { url: lienEspace(data.url) },
      }),
      // Nombre de non-lues sur l'icône de l'application installée.
      typeof data.unread === 'number' && self.navigator.setAppBadge
        ? self.navigator.setAppBadge(data.unread).catch(() => {})
        : null,
      // Espace ouvert : la cloche se met à jour aussitôt (et sonne).
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((fenetres) => fenetres.forEach((fenetre) => fenetre.postMessage({ type: 'zayan:notification' }))),
    ]),
  );
});

// Un clic ouvre la page de la notification, dans l'onglet de l'espace s'il y en a un.
/**
 * Fenêtre à réutiliser au clic sur une notification : une page de l'espace
 * (dans la portée du service worker), celle déjà sur la bonne adresse
 * d'abord ; jamais une autre page du même domaine (la marketplace quand
 * l'espace est servi sous /vendeur). null : en ouvrir une nouvelle.
 */
function fenetrePourNotification(fenetres, url, portee) {
  const espace = fenetres.filter((fenetre) => fenetre.url.startsWith(portee));
  return espace.find((fenetre) => fenetre.url === url) || espace[0] || null;
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(
    (async () => {
      const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const ouverte = fenetrePourNotification(fenetres, url, self.registration.scope);
      if (ouverte) {
        await ouverte.focus();
        if ('navigate' in ouverte) await ouverte.navigate(url).catch(() => {});
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
