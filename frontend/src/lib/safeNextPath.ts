// src/lib/safeNextPath.ts
//
// Paramètre « next » de /connexion : la page où aller une fois connecté.

const CHECK_ORIGIN = 'http://zayan.invalid';

/**
 * Le paramètre « next » s'il désigne une page de ce site (/vendeur/caisse?x=1),
 * sinon null. Sans ce contrôle, un lien piégé (/connexion?next=https://autre.site,
 * ou //autre.site, /\autre.site, que le navigateur lit comme une autre adresse)
 * enverrait la personne, une fois connectée, sur un site qui imite Zayan.
 * Le chemin est relu comme le ferait le navigateur, puis rendu sous sa forme
 * normalisée, qui ne doit pas non plus commencer par « // » (/.//autre.site
 * devient //autre.site).
 */
export function safeNextPath(next: string | null): string | null {
  if (!next?.startsWith('/')) return null;
  try {
    const url = new URL(next, CHECK_ORIGIN);
    if (url.origin !== CHECK_ORIGIN || url.pathname.startsWith('//')) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
