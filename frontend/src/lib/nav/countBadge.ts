/** Rubriques du tableau de bord qui peuvent porter une pastille « à traiter »
 * (voir GET /api/vendors/a-traiter/). */
export type ToProcessKey = 'commandes' | 'livraisons' | 'inventaire';
export type ToProcess = Partial<Record<ToProcessKey, number>>;

/** Texte de la pastille : rien à 0, « 99+ » au-delà de 99. */
export function countBadge(n: number | undefined): string | null {
  if (!n || n < 1) return null;
  return n > 99 ? '99+' : String(n);
}
