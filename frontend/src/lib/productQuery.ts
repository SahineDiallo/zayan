// src/lib/productQuery.ts
//
// Requête d'une liste de produits (hook useProducts) : filtres envoyés à
// l'API et clé du cache SWR. Sans React ni SWR, pour être partagée avec le
// serveur, qui charge les mêmes listes et remplit ce cache avant le premier
// rendu (voir lib/marketplaceData.ts).

import type { Product, ProductFilters } from '@/src/lib/api';

export interface Filters {
  search: string;
  page: number;
  categories: string[];
  subcategories: string[];
  minPrice: number;
  maxPrice: number;
  sortBy: 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'rating';
  promo?: boolean;
  vendor?: string;
  is_new?: boolean;
  is_best_seller?: boolean;
  is_gamme?: boolean;
}

export interface ProductsResponse {
  results: Product[];
  count: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
}

/** Aucun filtre : premiers produits, ordre par défaut. */
export const DEFAULT_FILTERS: Filters = {
  search: '',
  page: 1,
  categories: [],
  subcategories: [],
  minPrice: 0,
  maxPrice: 0,
  sortBy: 'featured',
};

const getOrderingParam = (sortBy: Filters['sortBy']): string => {
  switch (sortBy) {
    case 'price-asc': return 'price';
    case 'price-desc': return '-price';
    case 'newest': return '-created_at';
    case 'rating': return '-rating';
    default: return '';
  }
};

export interface ProductQuery {
  /** Catégorie de premier niveau passée à getProducts (undefined : toutes). */
  category: string | undefined;
  apiFilters: ProductFilters;
  /** Clé du cache SWR : la même pour les mêmes filtres, côté serveur comme navigateur. */
  key: [string, string, string];
}

export function productQuery(category?: string | null, filters: Filters = DEFAULT_FILTERS): ProductQuery {
  const apiFilters: ProductFilters = {
    page: filters.page,
    page_size: 24,
  };

  if (filters.search) apiFilters.search = filters.search;
  if (filters.categories.length > 0) apiFilters.categories = filters.categories;
  if (filters.subcategories.length > 0) apiFilters.subcategories = filters.subcategories;
  if (filters.minPrice > 0) apiFilters.min_price = filters.minPrice;
  // 0 means "no max" — prices are in FCFA (thousands), so a fixed numeric
  // sentinel like the old EUR-scale 200 would silently no-op every real filter.
  if (filters.maxPrice > 0) apiFilters.max_price = filters.maxPrice;
  if (filters.sortBy !== 'featured') apiFilters.ordering = getOrderingParam(filters.sortBy);
  if (filters.promo) apiFilters.promo = true;
  if (filters.vendor) apiFilters.vendor = filters.vendor;
  if (filters.is_new) apiFilters.is_new = true;
  if (filters.is_best_seller) apiFilters.is_best_seller = true;
  if (filters.is_gamme) apiFilters.is_gamme = true;

  return {
    category: category || undefined,
    apiFilters,
    key: ['/api/products', category || 'all', JSON.stringify(apiFilters)],
  };
}

/**
 * Filtres du catalogue (/boutique) d'après les paramètres de son adresse :
 * ?search=…&categories=a,b&min_price=…&max_price=…&sort=…&promo=1&page=2.
 * Lus de la même façon par la page dans le navigateur et par le serveur.
 */
export function catalogFilters(params: { get(name: string): string | null }): Filters {
  return {
    search: params.get('search') || '',
    page: parseInt(params.get('page') || '1', 10),
    categories: (params.get('categories') || '').split(',').map((s) => s.trim()).filter(Boolean),
    subcategories: [],
    minPrice: parseInt(params.get('min_price') || '0', 10),
    maxPrice: parseInt(params.get('max_price') || '0', 10),
    sortBy: (params.get('sort') as Filters['sortBy']) || 'featured',
    promo: params.get('promo') === '1',
  };
}

// Listes de la page d'accueil, définies ici pour que le serveur charge
// exactement celles qu'affichent les sections (components/home).

/** Onglets de TopSellingSection, selon l'onglet choisi. */
export const homeTabFilters = (tab: 'featured' | 'new' | 'bestseller'): Filters => ({
  ...DEFAULT_FILTERS,
  is_gamme: tab === 'featured',
  is_new: tab === 'new',
  is_best_seller: tab === 'bestseller',
});

/** Produits en promotion (ShopByDiscountsSection, ShopByDiscounts). */
export const HOME_PROMO_FILTERS: Filters = { ...DEFAULT_FILTERS, promo: true };

/** Carrousel de produits (ProductCarousel), selon son tri. */
export const carouselFilters = (sortBy: Filters['sortBy'] = 'featured'): Filters => ({ ...DEFAULT_FILTERS, sortBy });
