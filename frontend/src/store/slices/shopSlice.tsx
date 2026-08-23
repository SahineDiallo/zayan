import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { getCategoryTree } from '@/src/lib/api';

// ============================================================
// 1. INTERFACES & TYPES
// ============================================================

export interface Product {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  originalPrice?: number;
  image: string;
  category: string;
  rating: number;
  reviewCount: number;
  badge?: string;
  isNew?: boolean;
  isBestSeller?: boolean;
}

export interface Category {
  pkId: string;
  name: string;
  slug: string;
  description?: string;
  image?: string | null;
  children?: Category[];
  parent?: Category | null;
}

export interface FilterState {
  search: string;
  priceRange: [number, number];
  categories: string[];
  subcategories: string[];
  sortBy: 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'rating';
  viewCount: number;
}

export interface ShopState {
  categories: Category[] | null;
  products: Product[] | null;
  firstProduct: Product | null;
  activeCategorySlug: string | null;
  activeCategoryDetails: Category | null;
  filters: FilterState;
  currentPage: number;
  totalPages: number;
  totalItems: number;
  isLoadingCategories: boolean;
  isLoadingProducts: boolean;
  error: string | null;
}

// ============================================================
// 2. INITIAL STATE
// ============================================================

const initialState: ShopState = {
  categories: [],
  products: [],
  firstProduct: null,
  activeCategorySlug: null,
  activeCategoryDetails: null,
  filters: {
    search: '',
    priceRange: [0, 200],
    categories: [],
    subcategories: [],
    sortBy: 'featured',
    viewCount: 24,
  },
  currentPage: 1,
  totalPages: 1, // Start with 1 page
  totalItems: 0,
  isLoadingCategories: false,
  isLoadingProducts: false,
  error: null,
};

// ============================================================
// 3. THUNKS (ASYNC ACTIONS)
// ============================================================

// ✅ Thunks MUST be exported directly
export const fetchCategories = createAsyncThunk<Category[]>(
  'shop/fetchCategories',
  async (_, thunkAPI) => {
    try {
      return await getCategoryTree();
    } catch {
      return thunkAPI.rejectWithValue('Error fetching category tree');
    }
  }
);

export const fetchProductsByCategory = createAsyncThunk<
  Product[],
  string | undefined
>('shop/fetchProductsByCategory', async (slug, thunkAPI) => {
  try {
    const url = `${process.env.NEXT_PUBLIC_API_URL}/products/`;
    const params = new URLSearchParams();

    if (slug) {
      params.append('category', slug);
    }

    const queryString = params.toString();
    const res = await fetch(`${url}?${queryString}`);

    if (!res.ok) {
      throw new Error('Failed to fetch products');
    }

    const data: { results: Product[] } = await res.json();
    return data.results;
  } catch {
    return thunkAPI.rejectWithValue('Error fetching products');
  }
});

export const fetchHomeProducts = createAsyncThunk<Product[]>(
  'shop/fetchHomeProducts',
  async (_, thunkAPI) => {
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/products/?is_best_seller=true`
      );

      if (!res.ok) {
        throw new Error();
      }

      const data: { results: Product[] } = await res.json();
      return data.results;
    } catch {
      return thunkAPI.rejectWithValue('Error fetching home products');
    }
  }
);

// ============================================================
// 4. SLICE & REDUCERS
// ============================================================

const shopSlice = createSlice({
  name: 'shop',
  initialState,
  reducers: {
    setSearchFilter(state, action: PayloadAction<string>) {
      state.filters.search = action.payload;
    },
    setPriceRange(state, action: PayloadAction<[number, number]>) {
      state.filters.priceRange = action.payload;
    },
    toggleCategory(state, action: PayloadAction<string>) {
      const index = state.filters.categories.indexOf(action.payload);
      if (index > -1) {
        state.filters.categories.splice(index, 1);
      } else {
        state.filters.categories.push(action.payload);
      }
    },
    toggleSubcategory(state, action: PayloadAction<string>) {
      const index = state.filters.subcategories.indexOf(action.payload);
      if (index > -1) {
        state.filters.subcategories.splice(index, 1);
      } else {
        state.filters.subcategories.push(action.payload);
      }
    },
    setLoadingCategories(state, action: PayloadAction<boolean>) {
      state.isLoadingCategories = action.payload;
    },
    setLoadingProducts(state, action: PayloadAction<boolean>) {
      state.isLoadingProducts = action.payload;
    },
    setSortBy(state, action: PayloadAction<FilterState['sortBy']>) {
      state.filters.sortBy = action.payload;
    },
    setViewCount(state, action: PayloadAction<number>) {
      state.filters.viewCount = action.payload;
    },
    setCurrentPage(state, action: PayloadAction<number>) {
      state.currentPage = action.payload;
    },
    setFilters(state, action: PayloadAction<FilterState>) {
      state.filters = action.payload;
    },
    // ✅ NEW: Set total pages
    setTotalPages(state, action: PayloadAction<number>) {
      state.totalPages = action.payload;
    },
    
    // ✅ NEW: Set total items (optional)
    setTotalItems(state, action: PayloadAction<number>) {
      state.totalItems = action.payload;
    },
    
    clearFilters(state) {
      state.filters = initialState.filters;
    },
    setLoading(state, action: PayloadAction<boolean>) {
      state.isLoadingCategories = action.payload;
      state.isLoadingProducts = action.payload;
    },
    setError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
    },
    setProducts(state, action: PayloadAction<Product[]>) {
      state.products = action.payload;
    },
    setCategories(state, action: PayloadAction<string[]>) {
      state.filters.categories = action.payload;
    },
    setSubcategories(state, action: PayloadAction<string[]>) {
      state.filters.subcategories = action.payload;
    },
    setAvailableCategories(state, action: PayloadAction<Category[]>) {
      state.categories = action.payload;
    },
    setActiveCategoryDetails(state, action: PayloadAction<Category>) {
      state.activeCategoryDetails = action.payload;
    },
    setActiveCategorySlug(state, action: PayloadAction<string | null>) {
      state.activeCategorySlug = action.payload;
      if (!action.payload) {
        state.activeCategoryDetails = null;
      }
    },
    setFirstProduct: (state, action: PayloadAction<Product | null>) => {
      state.firstProduct = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // Categories
      .addCase(fetchCategories.pending, (state) => {
        state.isLoadingCategories = true;
        state.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.isLoadingCategories = false;
        state.categories = action.payload;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.isLoadingCategories = false;
        state.error = action.payload as string;
      })

      // Products by category
      .addCase(fetchProductsByCategory.pending, (state) => {
        state.isLoadingProducts = true;
        state.error = null;
      })
      .addCase(fetchProductsByCategory.fulfilled, (state, action) => {
        state.isLoadingProducts = false;
        state.products = action.payload;
      })
      .addCase(fetchProductsByCategory.rejected, (state, action) => {
        state.isLoadingProducts = false;
        state.error = action.payload as string;
      })

      // Home products
      .addCase(fetchHomeProducts.pending, (state) => {
        state.isLoadingProducts = true;
      })
      .addCase(fetchHomeProducts.fulfilled, (state, action) => {
        state.isLoadingProducts = false;
        state.products = action.payload;
      });
  },
});

// ============================================================
// 5. EXPORTS
// ============================================================

export const {
  setSearchFilter,
  setPriceRange,
  toggleCategory,
  toggleSubcategory,
  setSortBy,
  setViewCount,
  setCurrentPage,
  setCategories,
  setSubcategories,
  setTotalPages,    
  setTotalItems,
  setFilters,
  clearFilters,
  setLoading,
  setError,
  setActiveCategoryDetails,
  setActiveCategorySlug,
  setLoadingCategories,
  setLoadingProducts,
  setAvailableCategories,
  setFirstProduct,
  setProducts,
} = shopSlice.actions;

export default shopSlice.reducer;