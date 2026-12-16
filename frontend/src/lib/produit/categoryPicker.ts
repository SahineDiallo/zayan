// Fenêtre « Choisir une catégorie » du formulaire produit : familles
// proposées (réglage de la boutique), recherche, chemin affiché dans le champ
// et catégories déjà utilisées. On choisit une catégorie sans enfants : une
// sous-catégorie, ou une famille qui n'en a pas.
// Module pur (aucune importation `@/`) pour être testé par Node seul.

export interface PickerCategory {
  pkId: string;
  name: string;
  children?: PickerCategory[];
}

export interface SearchResult {
  category: PickerCategory;
  /** Famille de la catégorie, ou null quand c'est une famille sans sous-catégorie. */
  family: PickerCategory | null;
}

const MAX_RESULTS = 20;
const MAX_USED = 6;

/** Minuscules, sans accents, apostrophes typographiques ramenées à « ' ». */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .trim();
}

/**
 * Familles à proposer : celles choisies par la boutique (`familyIds`), dans
 * l'ordre de l'arbre ; toutes si elle n'en a choisi aucune, si `showAll`, ou
 * si aucune des familles choisies n'existe plus.
 */
export function visibleFamilies<T extends PickerCategory>(tree: T[], familyIds: readonly string[], showAll: boolean): T[] {
  if (showAll || familyIds.length === 0) return tree;
  const chosen = tree.filter((family) => familyIds.includes(family.pkId));
  return chosen.length > 0 ? chosen : tree;
}

/** Catégories qu'on peut choisir dont le nom contient `query` (début du nom d'abord). */
export function searchCategories(tree: PickerCategory[], query: string): SearchResult[] {
  const needle = normalize(query);
  if (!needle) return [];
  const results: (SearchResult & { rank: number; key: string })[] = [];
  for (const family of tree) {
    const leaves = family.children?.length ? family.children.map((c) => ({ category: c, family })) : [{ category: family, family: null }];
    for (const result of leaves) {
      const name = normalize(result.category.name);
      const at = name.indexOf(needle);
      if (at === -1) continue;
      results.push({ ...result, rank: at === 0 ? 0 : 1, key: name });
    }
  }
  return results
    .sort((a, b) => a.rank - b.rank || a.key.localeCompare(b.key, 'fr'))
    .slice(0, MAX_RESULTS)
    .map(({ category, family }) => ({ category, family }));
}

/** « Famille › Catégorie » (ou la famille seule) pour la catégorie `pkId` ; null si inconnue. */
export function categoryTrail(tree: PickerCategory[], pkId: string): string | null {
  for (const family of tree) {
    if (family.pkId === pkId) return family.name;
    const child = family.children?.find((c) => c.pkId === pkId);
    if (child) return `${family.name} › ${child.name}`;
  }
  return null;
}

/** Famille qui contient la catégorie `pkId` (pour rouvrir la fenêtre au bon endroit), ou null. */
export function familyOf<T extends PickerCategory>(tree: T[], pkId: string): T | null {
  return tree.find((family) => family.children?.some((c) => c.pkId === pkId)) ?? null;
}

interface CountedNode {
  pkId: string;
  name: string;
  product_count: number;
  children: CountedNode[];
}

/** Catégories où la boutique a déjà des produits (arbre de la boutique), les plus remplies d'abord. */
export function usedCategories(vendorTree: readonly CountedNode[]): { pkId: string; name: string }[] {
  const found: CountedNode[] = [];
  const walk = (nodes: readonly CountedNode[]) => {
    for (const node of nodes) {
      if (node.product_count > 0) found.push(node);
      walk(node.children);
    }
  };
  walk(vendorTree);
  return found
    .sort((a, b) => b.product_count - a.product_count || a.name.localeCompare(b.name, 'fr'))
    .slice(0, MAX_USED)
    .map(({ pkId, name }) => ({ pkId, name }));
}
