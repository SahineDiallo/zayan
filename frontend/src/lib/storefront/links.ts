// Où mène un lien du document (menu, boutons, barre d'annonce).

// Types de liens ici plutôt que dans types.ts : ce fichier reste sans
// dépendance pour que Node puisse le tester seul.
export type PagePath = '/' | '/boutique' | '/a-propos' | '/contact';
export type LinkKind = 'page' | 'product' | 'category' | 'gamme' | 'whatsapp' | 'url';
export type SiteLink = { kind: LinkKind; value: string };
export type ResolvedLink = SiteLink & { slug?: string };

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
      // Même adresse que categoryPath (shopCategories.ts) : /categorie/, pas /categories/.
      return link.slug ? { scope: 'shop', path: `/categorie/${encodeURIComponent(link.slug)}` } : null;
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
