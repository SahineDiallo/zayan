// src/lib/presentation.ts
//
// Liens et données de la page de présentation de Zayan (app/presentation).
// L'inscription et la connexion se font dans l'espace des établissements
// (app.zayan-sn.com quand il est activé, voir lib/shopUrl.ts).

import type { Plan } from '@/src/hooks/usePlans';
import { API_URL } from '@/src/lib/api';
import { DEMO_REQUEST_MESSAGE } from '@/src/lib/accueil/config';
import { whatsappUrl } from '@/src/lib/phone';
import { MARKETPLACE_SUBDOMAIN_ENABLED, appUrl, mainSiteUrl } from '@/src/lib/shopUrl';

export const SIGNUP_URL = appUrl('/devenir-vendeur');
export const LOGIN_URL = appUrl('/connexion');
/** La marketplace : marketplace.zayan-sn.com quand elle est sur son sous-domaine, sinon la racine (voir MAIN_SITE_URL). */
export const MARKETPLACE_URL = mainSiteUrl('/');
export const LEGAL_URL = mainSiteUrl('/mentions-legales');

/** Numéro WhatsApp de Zayan (il envoie aussi les messages aux boutiques et aux clients). */
const ZAYAN_WHATSAPP = '781695704';
export const ZAYAN_WHATSAPP_LABEL = '78 169 57 04';
export const WHATSAPP_URL =
  whatsappUrl(ZAYAN_WHATSAPP, 'Bonjour, je voudrais en savoir plus sur Zayan pour ma boutique.') ??
  `https://wa.me/221${ZAYAN_WHATSAPP}`;

/** Demande de démonstration : WhatsApp avec le message de lib/accueil/config. */
export const DEMO_URL = whatsappUrl(ZAYAN_WHATSAPP, DEMO_REQUEST_MESSAGE) ?? WHATSAPP_URL;

/** Questions techniques et pannes : le numéro du mentor, déjà affiché sur le site. */
export const SUPPORT_PHONE_LABEL = '78 821 02 21';
export const SUPPORT_TEL = 'tel:+221788210221';
export const CONTACT_EMAIL = 'contact@zayan-sn.com';

/**
 * Accueil de la présentation : la racine quand la marketplace est sur son
 * sous-domaine (proxy.ts), /presentation sinon.
 */
export const PRESENTATION_HOME = MARKETPLACE_SUBDOMAIN_ENABLED ? '/' : '/presentation';

/** Page d'un module (lib/presentationModules.ts), sous la même règle que l'accueil. */
export function featurePath(slug: string): string {
  return `${MARKETPLACE_SUBDOMAIN_ENABLED ? '' : '/presentation'}/fonctionnalites/${slug}`;
}

/** Ancres des sections, partagées par la navigation et les sections. */
export const SECTION_IDS = {
  features: 'fonctionnalites',
  rayons: 'rayons',
  confiance: 'confiance',
  assistant: 'assistant',
  site: 'site',
  steps: 'etapes',
  pricing: 'tarifs',
  faq: 'faq',
} as const;

/**
 * Les abonnements, tels que l'API les décrit (vendors/plans.py) : la page
 * montre toujours les vrais prix. null si l'API ne répond pas (8 s).
 */
export async function loadPlans(): Promise<Plan[] | null> {
  try {
    const response = await fetch(`${API_URL}/plans/`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const data: Plan[] | { results: Plan[] } = await response.json();
    return Array.isArray(data) ? data : data.results;
  } catch {
    return null;
  }
}

/** Mois offerts par le paiement annuel (12 moins les mois facturés), null sans prix annuel. */
export function monthsOffered(plan: Plan): number | null {
  if (!plan.price_year || !plan.annual_months_billed) return null;
  return 12 - plan.annual_months_billed;
}
