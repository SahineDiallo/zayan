// app/gammes/page.tsx : les gammes des boutiques (GammesView), préparées par
// le serveur, pour les moteurs de recherche.

import type { Metadata } from 'next';
import { SWRConfig } from 'swr';
import { publicGammesEntry, swrFallback } from '@/src/lib/marketplaceData';
import GammesView from './GammesView';

export const metadata: Metadata = {
  title: 'Nos gammes | Zayan',
  description: 'Des coffrets pensés par nos boutiques : plusieurs produits, un prix.',
};

// Régénérée au plus toutes les 10 minutes.
export const revalidate = 600;

export default async function GammesPage() {
  const fallback = await swrFallback(publicGammesEntry());
  return (
    <SWRConfig value={{ fallback }}>
      <GammesView />
    </SWRConfig>
  );
}
