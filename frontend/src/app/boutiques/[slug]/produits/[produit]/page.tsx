// app/boutiques/[slug]/produits/[produit]/page.tsx
//
// Fiche produit dans le site d'une boutique (awa.zayan-sn.com/produits/…) :
// même contenu que sur la marketplace (components/produit/ProductDetailsView),
// avec l'en-tête et le pied de page de la boutique. Un produit d'une autre
// boutique n'y a pas sa place : page introuvable (404).
//
// Le paramètre s'appelle « produit » : Next refuse deux « [slug] » dans le
// même chemin, celui de la boutique est déjà pris.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import ProductDetailsView from '@/src/components/produit/ProductDetailsView';
import { getProductDetail } from '@/src/lib/api';
import { excerpt, loadShop } from '@/src/lib/shopSite';

type PageProps = { params: Promise<{ slug: string; produit: string }> };

const loadProduct = cache(getProductDetail);

/** Le produit, s'il appartient à cette boutique. */
async function shopProduct(shopSlug: string, productSlug: string) {
  const [vendor, product] = await Promise.all([loadShop(shopSlug), loadProduct(productSlug)]);
  if (!vendor || !product || product.vendor?.slug !== vendor.slug) return null;
  return product;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, produit } = await params;
  const product = await shopProduct(slug, produit);
  if (!product) return { title: 'Produit introuvable' };
  // La description peut contenir du HTML (éditeur de texte riche).
  const description = excerpt(product.description.replace(/<[^>]*>/g, ' '));
  return { title: product.name, description: description || undefined };
}

export default async function ShopProductPage({ params }: PageProps) {
  const { slug, produit } = await params;
  if (!(await shopProduct(slug, produit))) notFound();
  return <ProductDetailsView slug={produit} />;
}
