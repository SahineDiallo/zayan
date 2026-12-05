// app/boutiques/[slug]/produits/[produit]/page.tsx
//
// Fiche produit dans le site d'une boutique (awa.zayan-sn.com/produits/…) :
// même contenu que sur la marketplace (components/produit/ProductDetailsView),
// avec l'en-tête et le pied de page de la boutique. Un produit d'une autre
// boutique n'y a pas sa place : page introuvable (404).
//
// C'est l'adresse de référence du produit : la fiche est rendue par le
// serveur (nom, prix, photos, description dans le HTML), avec son adresse
// canonique, son aperçu de partage et sa fiche schema.org « Product ». La
// même fiche sur la marketplace (app/produits/[slug]) renvoie ici.
//
// Le paramètre s'appelle « produit » : Next refuse deux « [slug] » dans le
// même chemin, celui de la boutique est déjà pris.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetailsView from '@/src/components/produit/ProductDetailsView';
import { loadProduct, loadShop, productJsonLd, shopProductMetadata } from '@/src/lib/shopSite';

type PageProps = { params: Promise<{ slug: string; produit: string }> };

/** La boutique et le produit, si le produit appartient à cette boutique. */
async function shopProduct(shopSlug: string, productSlug: string) {
  const [vendor, product] = await Promise.all([loadShop(shopSlug), loadProduct(productSlug)]);
  if (!vendor || !product || product.vendor?.slug !== vendor.slug) return null;
  return { vendor, product };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, produit } = await params;
  const found = await shopProduct(slug, produit);
  if (!found) return { title: 'Produit introuvable' };
  return shopProductMetadata(found.vendor, found.product);
}

export default async function ShopProductPage({ params }: PageProps) {
  const { slug, produit } = await params;
  const found = await shopProduct(slug, produit);
  if (!found) notFound();
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: productJsonLd(found.vendor, found.product) }} />
      <ProductDetailsView slug={produit} initialProduct={found.product} />
    </>
  );
}
