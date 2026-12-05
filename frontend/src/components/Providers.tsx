// app/providers.tsx
'use client';

import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { useSelectedLayoutSegments } from 'next/navigation';
import { store, persistor } from '@/src/store';
import { isCartRoute } from '@/src/lib/shopUrl';
import PageLoading from './PageLoading';

export function Providers({ children }: { children: React.ReactNode }) {
  // PersistGate relit le panier depuis le navigateur (localStorage), ce que
  // le serveur ne peut pas faire. Seuls le panier, la commande et son suivi
  // attendent cette relecture pour s'afficher (côté serveur : <PageLoading />) ;
  // toutes les autres pages, marketplace comme sites des boutiques, sont
  // rendues par le serveur, pour que les moteurs de recherche en voient le
  // contenu. Ce qu'elles affichent du panier (badge de l'en-tête, quantité
  // déjà ajoutée) attend la relecture : useCartRestored. Les segments de la
  // route (et non l'adresse) reconnaissent ces pages aussi sur un
  // sous-domaine, de façon identique côté serveur et navigateur.
  const waitsForCart = isCartRoute(useSelectedLayoutSegments());

  return (
    <Provider store={store}>
      {/* Enfant-fonction : même arbre quel que soit le cas, pas de remontage
          de toute la page en passant d'une page au panier. */}
      <PersistGate persistor={persistor}>
        {(bootstrapped) => (bootstrapped || !waitsForCart ? children : <PageLoading />)}
      </PersistGate>
    </Provider>
  );
}
