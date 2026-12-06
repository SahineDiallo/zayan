'use client';
// Nom de la boutique pour les sections (aplats avec son initiale, titre
// masqué de la page quand elle ne s'ouvre pas sur la grande bannière).

import { createContext, useContext, type ReactNode } from 'react';

const ShopNameContext = createContext('');

export function ShopNameProvider({ name, children }: { name: string; children: ReactNode }) {
  return <ShopNameContext.Provider value={name}>{children}</ShopNameContext.Provider>;
}

export function useShopName() {
  return useContext(ShopNameContext);
}
