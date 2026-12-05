// src/hooks/useFilteredProducts.tsx - UPDATED

import useSWR from 'swr';
import { getProducts, ProductFilters, Product } from '@/src/lib/api';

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

interface UseProductsReturn {
  products: Product[];
  totalPages: number;
  totalCount: number;
  isLoading: boolean;
  error: Error | undefined;
}

const getOrderingParam = (sortBy: Filters['sortBy']): string => {
  switch (sortBy) {
    case 'price-asc': return 'price';
    case 'price-desc': return '-price';
    case 'newest': return '-created_at';
    case 'rating': return '-rating';
    default: return '';
  }
};

export function useProducts(
  category?: string | null,  // ✅ Optional category
  filters?: Filters,
  // Données déjà chargées par le serveur (vitrine d'une boutique), affichées
  // dès le premier rendu, donc présentes dans la page envoyée aux moteurs.
  // Ne les passer que pour les filtres avec lesquels elles ont été chargées.
  fallbackData?: ProductsResponse
): UseProductsReturn {
  
  // Default filters if none provided
  const defaultFilters: Filters = {
    search: '',
    page: 1,
    categories: [],
    subcategories: [],
    minPrice: 0,
    maxPrice: 0,
    sortBy: 'featured',
  };
  
  const activeFilters = filters || defaultFilters;
  
  // Build API filters
  const apiFilters: ProductFilters = {
    page: activeFilters.page,
    page_size: 24,
  };

  if (activeFilters.search) {
    apiFilters.search = activeFilters.search;
  }

  if (activeFilters.categories.length > 0) {
    apiFilters.categories = activeFilters.categories;
  }

  if (activeFilters.subcategories.length > 0) {
    apiFilters.subcategories = activeFilters.subcategories;
  }

  if (activeFilters.minPrice > 0) {
    apiFilters.min_price = activeFilters.minPrice;
  }

  // 0 means "no max" — prices are in FCFA (thousands), so a fixed numeric
  // sentinel like the old EUR-scale 200 would silently no-op every real filter.
  if (activeFilters.maxPrice > 0) {
    apiFilters.max_price = activeFilters.maxPrice;
  }

  if (activeFilters.sortBy !== 'featured') {
    apiFilters.ordering = getOrderingParam(activeFilters.sortBy);
  }

  if (activeFilters.promo) {
    apiFilters.promo = true;
  }

  if (activeFilters.vendor) {
    apiFilters.vendor = activeFilters.vendor;
  }

  if (activeFilters.is_new) {
    apiFilters.is_new = true;
  }

  if (activeFilters.is_best_seller) {
    apiFilters.is_best_seller = true;
  }

  if (activeFilters.is_gamme) {
    apiFilters.is_gamme = true;
  }

  // ✅ Always create a valid cache key
  const cacheKey = [
    '/api/products',
    category || 'all',
    JSON.stringify(apiFilters)
  ];

  const { data, error, isLoading } = useSWR<ProductsResponse>(
    cacheKey,
    () => getProducts(category || undefined, apiFilters),
    {
      keepPreviousData: true,
      revalidateOnFocus: false,
      dedupingInterval: 2000,
      fallbackData,
    }
  );


  return {
    products: data?.results || [],
    totalPages: data?.total_pages || 1,
    totalCount: data?.count || 0,
    isLoading,
    error,
  };
}
