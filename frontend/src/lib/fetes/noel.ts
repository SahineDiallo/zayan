// Noël sur la page d'accueil : la période où la décoration s'affiche, et le
// dessin de la guirlande. Fonctions pures, testées par node:test.

/**
 * Du 1er décembre au 6 janvier inclus. Dakar vit à l'heure UTC toute
 * l'année : le jour UTC est le jour de Dakar.
 */
export function isFestiveSeason(date: Date): boolean {
  const month = date.getUTCMonth(); // 0 = janvier, 11 = décembre
  return month === 11 || (month === 0 && date.getUTCDate() <= 6);
}

type GarlandShape = { swags: number; depth: number };

/**
 * Fil de la guirlande dans un repère de 100 de large, accroché en haut (y = 0) :
 * un arc par feston, qui descend de `depth` en son milieu (point de contrôle à
 * 2 × depth pour une courbe du second degré).
 */
export function garlandPath({ swags, depth }: GarlandShape): string {
  const width = 100 / swags;
  let path = 'M0 0';
  for (let s = 0; s < swags; s += 1) {
    const start = s * width;
    path += ` Q${start + width / 2} ${2 * depth} ${start + width} 0`;
  }
  return path;
}

/** Position des ampoules sur le fil : `perSwag` par feston, régulièrement espacées. */
export function garlandBulbs({ swags, perSwag, depth }: GarlandShape & { perSwag: number }): { x: number; y: number }[] {
  const width = 100 / swags;
  const bulbs: { x: number; y: number }[] = [];
  for (let s = 0; s < swags; s += 1) {
    for (let k = 1; k <= perSwag; k += 1) {
      const t = k / (perSwag + 1);
      bulbs.push({ x: s * width + t * width, y: 4 * depth * t * (1 - t) });
    }
  }
  return bulbs;
}
