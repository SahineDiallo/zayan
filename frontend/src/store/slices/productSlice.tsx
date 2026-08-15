import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface Product {
  pkId: string;
  slug?: string;
  name: string;
  description: string;
  price: number;
  min_price?: number;
  originalPrice?: number;
  image: string;
  category: string;
  rating: number;
  reviewCount: number;
  badge?: string;
  isNew?: boolean;
  isBestSeller?: boolean;
}

export interface ProductsState {
  bundles: Product[];
  bestSellers: Product[];
  currentPage: number;
  totalPages: number;
  isLoading: boolean;
  error: string | null;
}

const initialState: ProductsState = {
  bundles: [
    {
      pkId: '1',
      name: 'Coffret Soja Fermenté',
      description: 'Essence + Sérum + Crème',
      price: 89.00,
      originalPrice: 115.00,
      image: '/EDEN0460.jpg',
      category: 'coffrets',
      rating: 4.8,
      reviewCount: 124,
      badge: '-20%',
    },
    {
      pkId: '2',
      name: 'Duo Hydratation Intense',
      description: 'Toner + Crème Hydratante',
      price: 65.00,
      originalPrice: 78.00,
      image: '/EDEN0457.jpg',
      category: 'coffrets',
      rating: 4.9,
      reviewCount: 89,
      badge: '-15%',
    },
    {
      pkId: '3',
      name: 'Routine Éclat Complet',
      description: 'Nettoyant + Sérum + Protection',
      price: 120.00,
      originalPrice: 145.00,
      image: '/EDEN0464.jpg',
      category: 'coffrets',
      rating: 4.7,
      reviewCount: 156,
      badge: '-17%',
    },
    {
      pkId: '4',
      name: 'Kit Découverte',
      description: '5 Mini Produits Essentiels',
      price: 45.00,
      image: '/EDEN0463.jpg',
      category: 'coffrets',
      rating: 4.6,
      reviewCount: 203,
      isNew: true,
    },
    {
      pkId: '5',
      name: 'Routine Éclat Complet',
      description: 'Nettoyant + Sérum + Protection',
      price: 120.00,
      originalPrice: 145.00,
      image: '/EDEN0464.jpg',
      category: 'coffrets',
      rating: 4.7,
      reviewCount: 156,
      badge: '-17%',
    },
    {
      pkId: '6',
      name: 'Kit Découverte',
      description: '5 Mini Produits Essentiels',
      price: 45.00,
      image: '/EDEN0460.jpg',
      category: 'coffrets',
      rating: 4.6,
      reviewCount: 203,
      isNew: true,
    },
    {
      pkId: '7',
      name: 'Routine Éclat Complet',
      description: 'Nettoyant + Sérum + Protection',
      price: 120.00,
      originalPrice: 145.00,
      image: '/EDEN0457.jpg',
      category: 'coffrets',
      rating: 4.7,
      reviewCount: 156,
      badge: '-17%',
    },
    {
      pkId: '8',
      name: 'Kit Découverte',
      description: '5 Mini Produits Essentiels',
      price: 45.00,
      image: '/EDEN0459.jpg',
      category: 'coffrets',
      rating: 4.6,
      reviewCount: 203,
      isNew: true,
    },
  ],
  bestSellers: [
    {
      pkId: '5',
      name: 'Sérum Soja Fermenté',
      description: 'Anti-âge & Hydratation',
      price: 38.00,
      image: '/EDEN0460.jpg',
      category: 'serums',
      rating: 4.9,
      reviewCount: 342,
      isBestSeller: true,
    },
    {
      pkId: '6',
      name: 'Crème Centella Asiatica',
      description: 'Réparatrice Apaisante',
      price: 32.00,
      image: '/EDEN0461.jpg',
      category: 'cremes',
      rating: 4.8,
      reviewCount: 278,
      isBestSeller: true,
    },
    {
      pkId: '7',
      name: 'Essence Galactomyces',
      description: 'Éclat & Texture Affinée',
      price: 42.00,
      image: '/EDEN0462.jpg',
      category: 'essences',
      rating: 4.7,
      reviewCount: 189,
      isBestSeller: true,
    },
    {
      pkId: '8',
      name: 'Tonique Bifida',
      description: 'Équilibre du Microbiome',
      price: 28.00,
      image: '/EDEN0463.jpg',
      category: 'toniques',
      rating: 4.8,
      reviewCount: 156,
      isBestSeller: true,
    },
    {
      pkId: '9',
      name: 'Huile Nettoyante Pure',
      description: 'Démaquillage Doux',
      price: 25.00,
      image: '/EDEN0464.jpg',
      category: 'nettoyants',
      rating: 4.6,
      reviewCount: 234,
    },
  ],
  currentPage: 1,
  totalPages: 1,
  isLoading: false,
  error: null,
};

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {
    setProducts: (state, action: PayloadAction<{ bundles?: Product[]; bestSellers?: Product[] }>) => {
      if (action.payload.bundles) {
        state.bundles = action.payload.bundles;
      }
      if (action.payload.bestSellers) {
        state.bestSellers = action.payload.bestSellers;
      }
    },
    setCurrentPage: (state, action: PayloadAction<number>) => {
      state.currentPage = action.payload;
    },
    setTotalPages: (state, action: PayloadAction<number>) => {
      state.totalPages = action.payload;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
  },
});

export const { setProducts, setCurrentPage, setTotalPages, setLoading, setError } = productsSlice.actions;
export default productsSlice.reducer;
