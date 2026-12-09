// Passage des réponses de la démo (page de présentation) à l'assistant
// d'inscription. Les deux pages ne partagent pas la mémoire de l'onglet
// (autres sous-domaines) : les réponses voyagent dans l'adresse du lien.

import type { ThemeId } from '../storefront/tokens';
import { SELLS, recommendTheme, type SellsKey } from './sells';

export const SHOP_NAME_MAX = 80;

// Copie de THEMES (storefront/themes.ts), que les tests ne peuvent pas importer.
const THEMES: readonly ThemeId[] = ['KARITE', 'BISSAP', 'SALOUM', 'TERANGA', 'THIOURAYE'];

function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, SHOP_NAME_MAX).trimEnd();
}

/** Offres connues, sans doublon, dans l'ordre de la liste. */
function orderedSells(keys: readonly string[]): SellsKey[] {
  return SELLS.filter((item) => keys.includes(item.key)).map((item) => item.key);
}

/** Paramètres du lien « Créer ma boutique » : '' si la démo n'a pas été touchée. */
export function demoQuery(input: { name: string; sells: readonly SellsKey[]; theme: ThemeId }): string {
  const params = new URLSearchParams();
  const name = cleanName(input.name);
  const sells = orderedSells(input.sells);
  if (name) params.set('nom', name);
  if (sells.length > 0) params.set('vend', sells.join(','));
  if (input.theme !== recommendTheme(sells)) params.set('theme', input.theme);
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Réponses lues dans l'adresse de l'assistant ; tout ce qui est inconnu est écarté. */
export function parseSeed(params: URLSearchParams): { name?: string; sells?: SellsKey[]; theme?: ThemeId } {
  const seed: { name?: string; sells?: SellsKey[]; theme?: ThemeId } = {};
  const name = cleanName(params.get('nom') ?? '');
  const sells = orderedSells((params.get('vend') ?? '').split(','));
  const theme = THEMES.find((item) => item === params.get('theme'));
  if (name) seed.name = name;
  if (sells.length > 0) seed.sells = sells;
  if (theme) seed.theme = theme;
  return seed;
}
