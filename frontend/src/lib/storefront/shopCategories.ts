// Catégories du site d'une boutique : le menu « Boutique » et les pages
// /categorie/<slug>. La source est l'arbre de /api/vendors/<slug>/categories-tree/,
// déjà limité aux branches où la boutique a un produit en vente ; chaque
// produit y est compté sur la catégorie où il est rangé, pas sur ses parents.
// Module pur (aucune importation `@/`) pour être testé par Node seul.

/** Ce que ce module lit d'un nœud de l'arbre (VendorCategoryTreeNode). */
export interface CategoryNode {
  name: string;
  slug: string;
  product_count: number;
  children: CategoryNode[];
}

export interface ShopCategoryLink {
  name: string;
  slug: string;
  /** Produits en vente dans la catégorie et ses sous-catégories. */
  count: number;
}

export interface ShopCategory extends ShopCategoryLink {
  /** Sous-catégories directes qui ont des produits. */
  children: ShopCategoryLink[];
}

/**
 * Adresse de la page d'une catégorie dans le site de la boutique. Pas
 * /categories/ : en production, nginx envoie ce chemin à Django
 * (/categories/tree/) sur tous les domaines, qui répond 400 pour une boutique.
 */
export function categoryPath(slug: string): string {
  return `/categorie/${encodeURIComponent(slug)}`;
}

/**
 * Adresse d'une recherche dans le catalogue de la boutique : le texte tapé
 * (?q=…), ou, sans texte, le catalogue avec son champ de recherche actif
 * (?recherche=1, voir VendorProductCatalog).
 */
export function shopSearchPath(text: string): string {
  const query = text.trim();
  return query ? `/boutique?q=${encodeURIComponent(query)}` : '/boutique?recherche=1';
}

function total(node: CategoryNode): number {
  return node.children.reduce((sum, child) => sum + total(child), node.product_count);
}

function withProducts(node: CategoryNode): ShopCategory | null {
  const count = total(node);
  if (count === 0) return null;
  const children = node.children
    .map((child) => ({ name: child.name, slug: child.slug, count: total(child) }))
    .filter((child) => child.count > 0);
  return { name: node.name, slug: node.slug, count, children };
}

/** Familles du menu « Boutique » : les racines qui ont des produits, dans l'ordre reçu. */
export function menuFamilies(tree: readonly CategoryNode[]): ShopCategory[] {
  return tree.map(withProducts).filter((family): family is ShopCategory => family !== null);
}

/**
 * La catégorie `slug` si la boutique y a des produits, avec son parent direct
 * (fil d'Ariane) ; null sinon.
 */
export function findCategory(
  tree: readonly CategoryNode[],
  slug: string,
  parent: { name: string; slug: string } | null = null,
): { category: ShopCategory; parent: { name: string; slug: string } | null } | null {
  for (const node of tree) {
    if (node.slug === slug) {
      const category = withProducts(node);
      return category ? { category, parent } : null;
    }
    const found = findCategory(node.children, slug, { name: node.name, slug: node.slug });
    if (found) return found;
  }
  return null;
}
