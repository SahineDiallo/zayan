// app/produits/[slug]/page.tsx
//
// Fiche produit de la marketplace (zayan-sn.com/produits/…). Son adresse de
// référence (canonique) est la même fiche dans le site de sa boutique
// (awa.zayan-sn.com/produits/…, voir app/boutiques/[slug]/produits) : les
// moteurs de recherche indexent celle-là, rendue par le serveur, au lieu de
// voir deux pages identiques. Le titre, la description et l'aperçu de
// partage (WhatsApp, Facebook) sont ceux du produit.

import type { Metadata } from 'next';
import ProductDetailsView from '@/src/components/produit/ProductDetailsView';
import { excerpt, loadProduct, loadShop, plainText, productImages } from '@/src/lib/shopSite';
import { absoluteShopUrl } from '@/src/lib/shopUrl';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  // API injoignable : la page s'affiche quand même, avec le titre du site.
  const product = await loadProduct(slug).catch(() => null);
  if (!product) return {};
  // Pas d'adresse de référence vers une boutique qui n'est pas publique (sa page répondrait 404).
  const vendor = product.vendor ? await loadShop(product.vendor.slug).catch(() => null) : null;
  const canonical = vendor ? absoluteShopUrl(vendor.slug, `/produits/${product.slug}`) : null;
  const description = excerpt(plainText(product.description)) || undefined;
  const image = productImages(product)[0];
  return {
    title: `${product.name} | Zayan`,
    description,
    alternates: canonical ? { canonical } : undefined,
    openGraph: {
      type: 'website',
      url: canonical ?? undefined,
      siteName: 'Zayan',
      locale: 'fr_SN',
      title: product.name,
      description,
      images: image ? [{ url: image, alt: product.name }] : undefined,
    },
  };
}

export default async function ProductDetailsPage({ params }: PageProps) {
  const { slug } = await params;
  return <ProductDetailsView slug={slug} />;
}
