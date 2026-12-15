// Le serveur enregistre toujours le lien complet d’une vidéo TikTok :
// https://www.tiktok.com/@compte/video/<numéro> (voir catalog/services/tiktok.py).

/** Numéro de la vidéo, nécessaire au lecteur intégré. */
export function tiktokVideoId(url: string): string | undefined {
  return /\/video\/(\d+)/.exec(url)?.[1];
}

/** Compte qui a publié la vidéo, par exemple « @ma.boutique ». */
export function tiktokAccount(url: string): string | undefined {
  return /tiktok\.com\/(@[^/?#]+)\/video\//.exec(url)?.[1];
}

interface Positioned {
  pkId: string;
  position: number;
}

/** Positions à enregistrer quand la vidéo `index` monte (-1) ou descend (+1).
 * Toute la liste est renumérotée 0, 1, 2… : deux vidéos à la même position
 * (anciennes données) s’échangent quand même. Seules les positions qui
 * changent sont renvoyées ; rien si la vidéo est déjà au bout. */
export function reorderPatches<T extends Positioned>(videos: T[], index: number, direction: -1 | 1): Positioned[] {
  const target = index + direction;
  if (target < 0 || target >= videos.length) return [];
  const order = [...videos];
  [order[index], order[target]] = [order[target], order[index]];
  return order
    .map((video, position) => ({ pkId: video.pkId, position, changed: video.position !== position }))
    .filter((p) => p.changed)
    .map(({ pkId, position }) => ({ pkId, position }));
}
