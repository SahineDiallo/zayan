// app/boutiques/page.tsx : la liste des boutiques (BoutiquesView), préparée
// par le serveur avec sa première page, pour les moteurs de recherche.

import type { Metadata } from 'next';
import { SWRConfig } from 'swr';
import { swrFallback, vendorListEntry } from '@/src/lib/marketplaceData';
import BoutiquesView from './BoutiquesView';

export const metadata: Metadata = {
  title: 'Nos boutiques | Zayan',
  description: 'Les boutiques de cosmétiques de Dakar et du Sénégal réunies sur Zayan : découvrez chaque marque et ses produits.',
};

// Régénérée au plus toutes les 10 minutes.
export const revalidate = 600;

export default async function BoutiquesPage() {
  const fallback = await swrFallback(vendorListEntry(1));
  return (
    <SWRConfig value={{ fallback }}>
      <BoutiquesView />
    </SWRConfig>
  );
}
