// src/lib/presentation.ts
//
// Liens et données de la page de présentation de Zayan (app/presentation).
// L'inscription et la connexion se font dans l'espace des établissements
// (app.zayan-sn.com quand il est activé, voir lib/shopUrl.ts).

import { appUrl, mainSiteUrl } from '@/src/lib/shopUrl';
import { whatsappUrl } from '@/src/lib/phone';

export const SIGNUP_URL = appUrl('/devenir-vendeur');
export const LOGIN_URL = appUrl('/connexion');
/** La marketplace ; le sous-projet B la fera pointer vers marketplace.zayan-sn.com. */
export const MARKETPLACE_URL = mainSiteUrl('/');
export const LEGAL_URL = mainSiteUrl('/mentions-legales');

/** Numéro WhatsApp de Zayan (il envoie aussi les messages aux boutiques et aux clientes). */
const ZAYAN_WHATSAPP = '781695704';
export const ZAYAN_WHATSAPP_LABEL = '78 169 57 04';
export const WHATSAPP_URL =
  whatsappUrl(ZAYAN_WHATSAPP, 'Bonjour, je voudrais en savoir plus sur Zayan pour ma boutique.') ??
  `https://wa.me/221${ZAYAN_WHATSAPP}`;

/** Questions techniques et pannes : le numéro du mentor, déjà affiché sur le site. */
export const SUPPORT_PHONE_LABEL = '78 821 02 21';
export const SUPPORT_TEL = 'tel:+221788210221';
export const CONTACT_EMAIL = 'contact@zayan-sn.com';

/** Ancres des sections, partagées par la navigation et les sections. */
export const SECTION_IDS = {
  features: 'fonctionnalites',
  assistant: 'assistant',
  site: 'site',
  steps: 'etapes',
  pricing: 'tarifs',
  faq: 'faq',
} as const;
