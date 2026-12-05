// app/providers.tsx
'use client';

import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { useSelectedLayoutSegments } from 'next/navigation';
import { store, persistor } from '@/src/store';
import { isShopSiteRoute } from '@/src/lib/shopUrl';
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
  // est rendu. Le site d'une boutique (app/boutiques/[slug]/…) s'affiche sans
  // attendre, pour que la page envoyée aux moteurs de recherche contienne la
  // boutique et ses produits ; il n'affiche pas le panier. Les segments de la
  // route (et non l'adresse) le reconnaissent aussi sur son sous-domaine, de
  // façon identique côté serveur et navigateur. Les autres pages ne changent
  // pas.
  const segments = useSelectedLayoutSegments();
  const isStorefront = isShopSiteRoute(segments);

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