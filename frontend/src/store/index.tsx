// src/store/index.ts
import { configureStore } from '@reduxjs/toolkit';
import { createTransform, persistStore, type PersistConfig, persistReducer, FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER } from 'redux-persist';
import storage from 'redux-persist/lib/storage';
import { combineReducers } from 'redux';

import productsReducer from './slices/productSlice';
import shopReducer from './slices/shopSlice';
import cartReducer, { type CartState } from './slices/cartSlice';

const rootReducer = combineReducers({
  products: productsReducer,
  shop: shopReducer,
  cart: cartReducer,
});

type StoreState = ReturnType<typeof rootReducer>;

// Panier relu depuis le navigateur : ses articles, sans les états passagers
// d'une visite précédente (un ajout interrompu par un rechargement laisserait
// isAddingItem à true, et les boutons « Ajouter » désactivés). Le rendu qui
// suit la relecture reste ainsi celui du serveur, hormis les articles.
const freshCartState = createTransform<CartState, CartState, StoreState>(
  (cart) => cart,
  (cart) => ({ ...cart, lastAddedItem: null, error: null, isAddingItem: false, isValidatingStock: false }),
  { whitelist: ['cart'] },
);

// Persist config for the whole store
const persistConfig: PersistConfig<StoreState> = {
  key: 'root',
  storage,
  whitelist: ['cart'], // Only cart reducer will be persisted
  transforms: [freshCartState],
};

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;