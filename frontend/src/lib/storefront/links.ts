// Où mène un lien du document (menu, boutons, barre d'annonce).

import type { ResolvedLink } from './types';

export type LinkTarget =
  | { scope: 'shop'; path: string }
  | { scope: 'site'; path: string }
  | { scope: 'external'; url: string }
  | { scope: 'whatsapp' };

/** Segment de route des pages propres au site (pour marquer la page active). */
export const PAGE_SEGMENT: Record<string, string | null> = {
  '/': null,
  '/boutique': 'boutique',
  '/a-propos': 'a-propos',
  '/contact': 'contact',
};

export function linkTarget(link: ResolvedLink): LinkTarget | null {
  switch (link.kind) {
    case 'page':
      return { scope: 'shop', path: link.value };
    case 'product':
      return link.slug ? { scope: 'shop', path: `/produits/${link.slug}` } : null;
    case 'category':
      return link.slug ? { scope: 'shop', path: `/boutique?category=${encodeURIComponent(link.slug)}` } : null;
    case 'gamme':
      // Les pages de gamme restent sur la marketplace (voir le ledger, tâche 6).
      return link.slug ? { scope: 'site', path: `/gammes/${link.slug}` } : null;
    case 'whatsapp':
      return { scope: 'whatsapp' };
    case 'url':
      return { scope: 'external', url: link.value };
    default:
      return null;
  }
}
