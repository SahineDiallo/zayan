// src/hooks/useCart.ts
'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useAppDispatch, useAppSelector } from '@/src/store/hook';
import {
  addItemOptimistic,
  revertAddItem,
  updateItemQuantity,
  removeItem,
  clearCart,
  setError,
  setAddingItem,
  clearLastAdded,
  validateStock,
  validateCartStock,
  calculateTotals,
  CartItem,
} from '@/src/store/slices/cartSlice';
import { RootState, persistor } from '@/src/store';

const subscribeToPersistor = (onChange: () => void) => persistor.subscribe(onChange);
const isCartRestored = () => persistor.getState().bootstrapped;

/**
 * Vrai une fois le panier relu depuis le navigateur (localStorage). Faux
 * pendant le rendu serveur et l'hydratation : sur une page rendue par le
 * serveur (site d'une boutique, voir Providers.tsx), afficher le nombre
 * d'articles seulement ensuite garde les deux rendus identiques.
 */
export function useCartRestored(): boolean {
  return useSyncExternalStore(subscribeToPersistor, isCartRestored, () => false);
}

export function useCart() {
  const dispatch = useAppDispatch();
  const { items, lastAddedItem, error, isAddingItem, isValidatingStock } = useAppSelector(
    (state: RootState) => state.cart
  );

  const totals = calculateTotals(items);

  const addToCart = useCallback(async (
    item: Omit<CartItem, 'max_stock'> & { stock: number }
  ) => {
    try {
      // 1. Optimistic update - UI updates instantly
      dispatch(setAddingItem(true));
      dispatch(addItemOptimistic(item));

      // 2. Validate stock with backend
      const resultAction = await dispatch(validateStock({
        product_id: item.product_id,
        variant_id: item.variant_id,
        quantity: item.quantity
      }));

      // 3. If validation fails, revert the optimistic update
      if (validateStock.rejected.match(resultAction)) {
        dispatch(revertAddItem({
          product_id: item.product_id,
          variant_id: item.variant_id,
          quantity: item.quantity
        }));
        dispatch(setError(resultAction.payload as string || 'Stock insuffisant'));
        return;
      }

      // 4. Success - show toast
      dispatch(setLastAddedItem(item.name));
      setTimeout(() => {
        dispatch(clearLastAdded());
      }, 3000);
      
    } catch (err) {
      dispatch(setError('Erreur lors de l\'ajout au panier'));
    } finally {
      dispatch(setAddingItem(false));
    }
  }, [dispatch]);

  const updateQuantity = useCallback(async (
    product_id: string,
    variant_id: string | null,
    quantity: number
  ) => {
    const item = items.find(i => i.product_id === product_id && i.variant_id === variant_id);
    if (!item) return;

    // Only validate if quantity increased
    if (quantity > item.quantity) {
      try {
        // Validate stock with backend
        const resultAction = await dispatch(validateStock({
          product_id,
          variant_id,
          quantity: quantity - item.quantity // Only check the additional quantity
        }));

        if (validateStock.rejected.match(resultAction)) {
          dispatch(setError(resultAction.payload as string || 'Stock insuffisant'));
          return;
        }
      } catch (err) {
        dispatch(setError('Erreur lors de la validation du stock'));
        return;
      }
    }

    // Update quantity optimistically
    dispatch(updateItemQuantity({ product_id, variant_id, quantity }));
  }, [dispatch, items]);

  const removeFromCart = useCallback((
    product_id: string,
    variant_id: string | null
  ) => {
    dispatch(removeItem({ product_id, variant_id }));
  }, [dispatch]);

  const validateCheckout = useCallback(async () => {
    const resultAction = await dispatch(validateCartStock(items));
    
    if (validateCartStock.rejected.match(resultAction)) {
      return { 
        valid: false, 
        error: resultAction.payload as string 
      };
    }
    
    return { valid: true, data: resultAction.payload };
  }, [dispatch, items]);

  const isInCart = useCallback((product_id: string, variant_id: string | null) => {
    return items.some(
      i => i.product_id === product_id && i.variant_id === variant_id
    );
  }, [items]);

  const getItemQuantity = useCallback((product_id: string, variant_id: string | null) => {
    const item = items.find(
      i => i.product_id === product_id && i.variant_id === variant_id
    );
    return item?.quantity || 0;
  }, [items]);

  return {
    // Data
    items,
    ...totals,
    lastAddedItem,
    error,
    isAddingItem,
    isValidatingStock,
    
    // Actions
    addToCart,
    updateQuantity,
    removeFromCart,
    clearCart: () => dispatch(clearCart()),
    validateCheckout,
    
    // Helpers
    isInCart,
    getItemQuantity,
  };
}

// Helper
function setLastAddedItem(name: string) {
  return { type: 'cart/setLastAddedItem', payload: name };
}