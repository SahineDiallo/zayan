// Page résolue d'une boutique, lue une seule fois par rendu (layout et
// accueil la partagent).

import { cache } from 'react';
import { getShopStorefront, getVendorCategoriesTree } from '@/src/lib/api';

export const loadStorefront = cache((slug: string) => getShopStorefront(slug).catch(() => null));

/** Arbre des catégories où la boutique a des produits (menu et pages de catégorie) ; null si l'API ne répond pas. */
export const loadShopCategories = cache((slug: string) =>
  getVendorCategoriesTree(slug).then((tree) => tree.children).catch(() => null),
);
