// Assistant de création (spec D2 §3.2) : ce que vend la boutique, le thème
// conseillé, le texte d'accueil et l'adresse du site calculée en direct.
// Module pur (aucune importation `@/`) pour être testé par Node seul.
// Le serveur reste juge : storefront/document.py (sells_text) et
// vendors/subdomains.py (subdomain_slug_base) ; les tests vérifient que les
// deux donnent les mêmes résultats.

import type { ThemeId } from '../storefront/tokens.js';

export type SellsKey = 'soins' | 'cheveux' | 'naturel' | 'maquillage' | 'mode' | 'parfums' | 'bijoux' | 'epicerie' | 'autre';

export const SELLS: readonly { key: SellsKey; label: string; word: string | null; theme: ThemeId | null }[] = [
  { key: 'soins', label: 'Soins du visage et du corps', word: 'soins', theme: 'KARITE' },
  { key: 'cheveux', label: 'Cheveux', word: 'produits capillaires', theme: 'KARITE' },
  { key: 'naturel', label: 'Produits naturels', word: 'produits naturels', theme: 'KARITE' },
  { key: 'maquillage', label: 'Maquillage', word: 'maquillage', theme: 'BISSAP' },
  { key: 'mode', label: 'Mode', word: 'mode', theme: 'BISSAP' },
  { key: 'parfums', label: 'Parfums', word: 'parfums', theme: 'SALOUM' },
  { key: 'bijoux', label: 'Bijoux et accessoires', word: 'bijoux', theme: 'SALOUM' },
  { key: 'epicerie', label: 'Épicerie bio', word: 'épicerie bio', theme: 'KARITE' },
  { key: 'autre', label: 'Autre chose', word: null, theme: 'TERANGA' },
];

// Ordre de départage : Karité d'abord (thème de repli), Teranga en dernier,
// choisi seulement quand « Autre chose » l'emporte seul.
const THEME_ORDER: readonly ThemeId[] = ['KARITE', 'BISSAP', 'SALOUM', 'THIOURAYE', 'TERANGA'];

/** Le thème qui recueille le plus de réponses ; égalité : Karité, Bissap, Saloum, Thiouraye, Teranga. */
export function recommendTheme(keys: readonly SellsKey[]): ThemeId {
  const counts = new Map<ThemeId, number>();
  for (const item of SELLS) {
    if (item.theme && keys.includes(item.key)) counts.set(item.theme, (counts.get(item.theme) ?? 0) + 1);
  }
  let best: ThemeId = 'KARITE';
  let bestCount = 0;
  for (const theme of THEME_ORDER) {
    const count = counts.get(theme) ?? 0;
    if (count > bestCount) {
      best = theme;
      bestCount = count;
    }
  }
  return best;
}

/** Texte de la bannière de départ, comme sells_text côté serveur. */
export function sellsText(keys: readonly SellsKey[]): string {
  const words = SELLS.filter((item) => item.word && keys.includes(item.key)).map((item) => item.word as string);
  if (words.length === 0) return 'Découvrez notre sélection, à commander en ligne.';
  const listed = words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} et ${words[words.length - 1]}`;
  return `${listed.charAt(0).toUpperCase()}${listed.slice(1)}, à commander en ligne.`;
}

const SLUG_MAX_LENGTH = 50;
const SUBDOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
// Copie de RESERVED_SUBDOMAINS (vendors/subdomains.py) : à tenir à jour ensemble.
const RESERVED = new Set([
  'www', 'api', 'app', 'admin', 'administrateur', 'zayan', 'marchands', 'marchand', 'marketplace',
  'boutique', 'boutiques', 'vendeur', 'vendeurs', 'gestion', 'compte',
  'static', 'media', 'cdn', 'assets', 'images',
  'mail', 'webmail', 'smtp', 'imap', 'pop', 'ftp', 'ns1', 'ns2', 'autodiscover',
  'blog', 'aide', 'support', 'contact', 'status', 'docs',
  'dev', 'test', 'staging', 'demo', 'localhost',
]);

function isValidSubdomain(slug: string): boolean {
  return SUBDOMAIN_RE.test(slug) && slug.slice(2, 4) !== '--' && !RESERVED.has(slug);
}

function trimChars(value: string, chars: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && chars.includes(value[start])) start += 1;
  while (end > start && chars.includes(value[end - 1])) end -= 1;
  return value.slice(start, end);
}

/** Adresse tirée du nom, comme subdomain_slug_base (slugify de Django, puis règles DNS). */
export function slugFromName(name: string): string {
  // slugify de Django : lettres ASCII seulement, minuscules, ponctuation retirée.
  const ascii = name.normalize('NFKD').replace(/[^\x00-\x7F]/g, '').toLowerCase();
  let slug = trimChars(ascii.replace(/[^\w\s-]/g, '').replace(/[-\s]+/g, '-'), '-_');
  slug = trimChars(slug.replace(/_/g, '-').replace(/-{2,}/g, '-'), '-');
  slug = trimChars(slug.slice(0, SLUG_MAX_LENGTH), '-');
  if (!slug) return 'ma-boutique';
  if (!isValidSubdomain(slug)) slug = trimChars(`boutique-${slug}`.slice(0, SLUG_MAX_LENGTH), '-');
  return slug;
}
