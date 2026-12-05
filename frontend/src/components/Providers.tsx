// app/providers.tsx
'use client';

import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { useSelectedLayoutSegments } from 'next/navigation';
import { store, persistor } from '@/src/store';
import { isShopContentRoute } from '@/src/lib/shopUrl';
import { Loader2 } from 'lucide-react';

function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
    </div>
  );
}


export function Providers({ children }: { children: React.ReactNode }) {
  // PersistGate attend que le panier soit relu depuis le navigateur
  // (localStorage) avant d'afficher la page : côté serveur, seul <Loading />
  // est rendu. Les pages du site d'une boutique (app/boutiques/[slug]/…)
  // s'affichent sans attendre, pour que la page envoyée aux moteurs de
  // recherche contienne la boutique et ses produits ; le badge du panier de
  // son en-tête attend la relecture (ShopHeader). Son panier et sa commande,
  // eux, attendent comme les autres pages. Les segments de la route (et non
  // l'adresse) reconnaissent ces pages aussi sur le sous-domaine, de façon
  // identique côté serveur et navigateur.
  const segments = useSelectedLayoutSegments();
  const isStorefront = isShopContentRoute(segments);

  return (
    <Provider store={store}>
      {/* Enfant-fonction : même arbre quel que soit le cas, pas de remontage
          de toute la page en passant de la vitrine au reste du site. */}
      <PersistGate persistor={persistor}>
        {(bootstrapped) => (bootstrapped || isStorefront ? children : <Loading />)}
      </PersistGate>
    </Provider>
  );
}