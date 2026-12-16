// Informations commerciales de l'accueil, à modifier ici seulement. Rien n'y
// est inventé : une liste vide cache la partie qui l'affiche.

export type Testimonial = {
  /** Les mots du commerçant, recopiés tels quels, avec son accord. */
  quote: string;
  author: string;
  shop: string;
  city?: string;
};

/** Vrais témoignages de commerçants qui utilisent Zayan. Vide : la partie reste cachée. */
export const TESTIMONIALS: Testimonial[] = [];

/** Boutique de démonstration ouverte depuis l'accueil (« Voir une vraie boutique »). */
export const DEMO_SHOP_SLUG = 'zayden';

/** Message déjà écrit quand un visiteur demande une démonstration sur WhatsApp. */
export const DEMO_REQUEST_MESSAGE = 'Bonjour, je voudrais une démonstration de Zayan pour ma boutique.';
