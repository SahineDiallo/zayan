// app/produits/[slug]/page.tsx : fiche produit de la marketplace. Son
// contenu (components/produit/ProductDetailsView) sert aussi au site des
// boutiques (app/boutiques/[slug]/produits/[produit]).

import ProductDetailsView from '@/src/components/produit/ProductDetailsView';

export default async function ProductDetailsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ProductDetailsView slug={slug} />;
}
