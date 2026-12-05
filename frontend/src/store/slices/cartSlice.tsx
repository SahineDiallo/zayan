// src/store/slices/cartSlice.ts
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { persistReducer } from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import { apiClient, ApiError } from '@/src/lib/apiClient';

// ─── Types ────────────────────────────────────────────────────────────────────
export interface CartItem {
  product_id: string;
  variant_id: string | null;
  quantity: number;
  name: string;
  slug: string;
  price: number;
  original_price?: number | null;
  image: string | null;
  variant_display?: string;
  sku?: string;
  max_stock: number;
}

export interface CartState {
  items: CartItem[];
  initialized: boolean;
  lastAddedItem: string | null;
  error: string | null;
  isAddingItem: boolean;
  isValidatingStock: boolean;
}

// ─── Async Thunks for Stock Validation ───────────────────────────────────────

/**
 * Validate stock with backend before adding to cart
 */
export const validateStock = createAsyncThunk(
  'cart/validateStock',
  async ({ 
    product_id, 
    variant_id, 
    quantity 
  }: { 
    product_id: string; 
    variant_id: string | null; 
    quantity: number;
  }, { rejectWithValue }) => {
    try {
      return await apiClient.post('/products-check/validate-stock/', { product_id, variant_id, quantity });
    } catch (error) {
      if (error instanceof ApiError) {
        const body = error.body as { error?: string } | undefined;
        return rejectWithValue(body?.error || 'Stock insuffisant');
      }
      return rejectWithValue('Erreur de connexion au serveur');
    }
  }
);

/**
 * Validate entire cart at checkout
 */
export const validateCartStock = createAsyncThunk(
  'cart/validateCartStock',
  async (items: CartItem[], { rejectWithValue }) => {
    try {
      return await apiClient.post('/products-check/validate-cart/', { items });
    } catch (error) {
      if (error instanceof ApiError) {
        const body = error.body as { error?: string } | undefined;
        return rejectWithValue(body?.error || 'Stock insuffisant');
      }
      return rejectWithValue('Erreur de connexion au serveur');
    }
  }
);

// ─── Totals calculation ──────────────────────────────────────────────────────
// Sans la livraison : ses frais sont ceux de la boutique, calculés par le
// backend (useShippingEstimate, catalog/services/shipping.py).
export const calculateTotals = (items: CartItem[]) => {
  const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const total = subtotal;
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  
  return {
    subtotal,
    total,
    itemCount,
    formatted: {
      subtotal: `${subtotal.toLocaleString('fr-FR')} FCFA`,
      total: `${total.toLocaleString('fr-FR')} FCFA`,
    }
  };
};

// ─── Initial state ───────────────────────────────────────────────────────────
const initialState: CartState = {
  items: [],
  initialized: true,
  lastAddedItem: null,
  error: null,
  isAddingItem: false,
  isValidatingStock: false,
};

// ─── Slice ───────────────────────────────────────────────────────────────────
const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    // Optimistic add - updates UI immediately
    addItemOptimistic: (state, action: PayloadAction<Omit<CartItem, 'max_stock'> & { stock: number }>) => {
      const { stock, ...itemData } = action.payload;
      const newItem = {
        ...itemData,
        max_stock: stock,
      };
      
      const existingIndex = state.items.findIndex(
        item => item.product_id === newItem.product_id && 
                item.variant_id === newItem.variant_id
      );

      if (existingIndex >= 0) {
        state.items[existingIndex].quantity += newItem.quantity;
      } else {
        state.items.push(newItem);
      }

      state.lastAddedItem = newItem.name;
      state.error = null;
    },

    // Revert optimistic add if stock validation fails
    revertAddItem: (state, action: PayloadAction<{ 
      product_id: string; 
      variant_id: string | null;
      quantity: number;
    }>) => {
      const { product_id, variant_id, quantity } = action.payload;
      const index = state.items.findIndex(
        i => i.product_id === product_id && i.variant_id === variant_id
      );
      
      if (index >= 0) {
        state.items[index].quantity -= quantity;
        if (state.items[index].quantity <= 0) {
          state.items.splice(index, 1);
        }
      }
    },

    // Update item quantity
    updateItemQuantity: (
      state, 
      action: PayloadAction<{ product_id: string; variant_id: string | null; quantity: number }>
    ) => {
      const { product_id, variant_id, quantity } = action.payload;
      const item = state.items.find(
        i => i.product_id === product_id && i.variant_id === variant_id
      );
      
      if (item) {
        item.quantity = Math.min(Math.max(1, quantity), item.max_stock);
      }
    },

    // Remove item from cart
    removeItem: (state, action: PayloadAction<{ product_id: string; variant_id: string | null }>) => {
      const { product_id, variant_id } = action.payload;
      state.items = state.items.filter(
        i => !(i.product_id === product_id && i.variant_id === variant_id)
      );
    },

    // Clear entire cart
    clearCart: (state) => {
      state.items = [];
    },

    // Clear last added item
    clearLastAdded: (state) => {
      state.lastAddedItem = null;
    },

    // Set error
    setError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
    },

    // Clear error
    clearError: (state) => {
      state.error = null;
    },

    // Set adding state
    setAddingItem: (state, action: PayloadAction<boolean>) => {
      state.isAddingItem = action.payload;
    },
  },
  
  extraReducers: (builder) => {
    // Validate Stock
    builder
      .addCase(validateStock.pending, (state) => {
        state.isValidatingStock = true;
        state.error = null;
      })
      .addCase(validateStock.fulfilled, (state) => {
        state.isValidatingStock = false;
      })
      .addCase(validateStock.rejected, (state, action) => {
        state.isValidatingStock = false;
        state.error = action.payload as string;
      });

    // Validate Cart Stock
    builder
      .addCase(validateCartStock.pending, (state) => {
        state.isValidatingStock = true;
        state.error = null;
      })
      .addCase(validateCartStock.fulfilled, (state) => {
        state.isValidatingStock = false;
      })
      .addCase(validateCartStock.rejected, (state, action) => {
        state.isValidatingStock = false;
        state.error = action.payload as string;
      });
  },
});

// ─── Persist configuration ───────────────────────────────────────────────────
const persistConfig = {
  key: 'cart',
  storage,
  whitelist: ['items'], // Only persist items
};

export const {
  addItemOptimistic,
  revertAddItem,
  updateItemQuantity,
  removeItem,
  clearCart,
  clearLastAdded,
  setError,
  clearError,
  setAddingItem,
} = cartSlice.actions;

export default persistReducer(persistConfig, cartSlice.reducer);