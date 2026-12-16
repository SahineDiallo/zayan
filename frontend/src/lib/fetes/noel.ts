// Fêtes de fin d'année sur la page d'accueil : la période et son moment (Noël,
// puis le nouvel an), le dessin de la guirlande et les paillettes dorées.
// Fonctions pures, testées par node:test.

export type FestivePhase = 'noel' | 'nouvel-an';
export type FestiveMoment = { phase: FestivePhase; year: number };

/**
 * Noël du 1er au 25 décembre, le nouvel an du 26 décembre au 6 janvier inclus ;
 * `year` est l'année qui commence. Dakar vit à l'heure UTC toute l'année : le
 * jour UTC est le jour de Dakar.
 */
export function festiveMoment(date: Date): FestiveMoment | null {
  const month = date.getUTCMonth(); // 0 = janvier, 11 = décembre
  const day = date.getUTCDate();
  const year = date.getUTCFullYear();
  if (month === 11) return { phase: day <= 25 ? 'noel' : 'nouvel-an', year: year + 1 };
  if (month === 0 && day <= 6) return { phase: 'nouvel-an', year };
  return null;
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

export type Sparkle = { left: number; top: number; size: number; duration: number; delay: number; star: boolean; tone: number };

/**
 * Paillettes qui tombent sur le panneau prune, toujours les mêmes (même dessin
 * au serveur et dans le navigateur) : une par colonne de largeur égale, décalée
 * au hasard dans sa colonne. `top` sert quand l'appareil demande moins
 * d'animations ; le délai négatif fait partir chaque paillette déjà en chute.
 */
export function sparkles(count: number): Sparkle[] {
  let seed = 20261225;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const round = (value: number) => Math.round(value * 10) / 10;
  return Array.from({ length: count }, (_, i) => {
    const duration = round(10 + random() * 8);
    return {
      left: round(((i + 0.1 + random() * 0.8) * 100) / count),
      top: round(random() * 100),
      size: round(5 + random() * 8),
      duration,
      delay: -round(random() * duration),
      star: random() < 0.6,
      tone: Math.floor(random() * 3),
    };
  });
}
