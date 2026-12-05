// app/gammes/[slug]/page.tsx : une gamme (GammeView), préparée par le serveur
// avec son titre, sa description et son image d'aperçu. Gamme inconnue :
// 404. API injoignable : la page s'affiche et la charge elle-même.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SWRConfig } from 'swr';
import { loadPublicGamme, publicGammeKey } from '@/src/lib/marketplaceData';
import { excerpt, mediaUrl, plainText } from '@/src/lib/shopSite';
import { hasRealImage } from '@/src/lib/utils';
import GammeView from './GammeView';

type PageProps = { params: Promise<{ slug: string }> };

// Régénérée au plus toutes les 10 minutes.
export const revalidate = 600;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const gamme = await loadPublicGamme(slug);
  if (!gamme || gamme === 'missing') return {};
  const description = excerpt(plainText(gamme.description)) || `Gamme de ${gamme.vendor_name} sur Zayan.`;
  return {
    title: `${gamme.name} | Zayan`,
    description,
    openGraph: {
      type: 'website',
      siteName: 'Zayan',
      locale: 'fr_SN',
      title: gamme.name,
      description,
      // L'image par défaut de l'API (gamme sans photo) n'est pas un aperçu.
      images: hasRealImage(gamme.image) ? [{ url: mediaUrl(gamme.image), alt: gamme.name }] : undefined,
    },
  };
}

export default async function GammePage({ params }: PageProps) {
  const { slug } = await params;
  const gamme = await loadPublicGamme(slug);
  if (gamme === 'missing') notFound();
  return (
    <SWRConfig value={{ fallback: gamme ? { [publicGammeKey(slug)]: gamme } : {} }}>
      <GammeView />
    </SWRConfig>
  );
}
