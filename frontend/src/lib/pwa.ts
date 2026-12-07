import { APP_SUBDOMAIN_ENABLED } from './shopUrl';

// Application installable de l'espace boutique : elle s'ouvre sur le tableau
// de bord et son service worker ne gère que l'espace. Sur app.zayan-sn.com
// tout l'hôte est l'espace (« / ») ; sinon l'espace vit sous /vendeur.
export const PWA_SCOPE = APP_SUBDOMAIN_ENABLED ? '/' : '/vendeur';

export const PWA_MANIFEST_PATH = '/espace.webmanifest';
export const PWA_THEME_COLOR = '#9B0762';
