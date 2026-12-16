// app/produits/[slug]/page.tsx
//
// Fiche produit de la marketplace (zayan-sn.com/produits/…). Son adresse de
// référence (canonique) est la même fiche dans le site de sa boutique
// (awa.zayan-sn.com/produits/…, voir app/boutiques/[slug]/produits) : les
// moteurs de recherche indexent celle-là, rendue par le serveur, au lieu de
// voir deux pages identiques. Le titre, la description et l'aperçu de
// partage (WhatsApp, Facebook) sont ceux du produit.

import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import ProductDetailsView from '@/src/components/produit/ProductDetailsView';
import { excerpt, loadProduct, loadShop, plainText, productDescription, productImages } from '@/src/lib/shopSite';
import { absoluteShopUrl, MARKETPLACE_PUBLIC, shopUrl } from '@/src/lib/shopUrl';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  // API injoignable : la page s'affiche quand même, avec le titre du site.
  const product = await loadProduct(slug).catch(() => null);
  if (!product) return {};
  // Pas d'adresse de référence vers une boutique qui n'est pas publique (sa page répondrait 404).
  const vendor = product.vendor ? await loadShop(product.vendor.slug).catch(() => null) : null;
  const canonical = vendor ? absoluteShopUrl(vendor.slug, `/produits/${product.slug}`) : null;
  // Sans description rédigée : une phrase avec le nom du produit et de sa boutique.
  const description = vendor
    ? productDescription(product, vendor)
    : excerpt(plainText(product.description)) || `${product.name} sur Zayan, la marketplace de cosmétiques du Sénégal.`;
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
  // La fiche lue pour les métadonnées (loadProduct la garde le temps du
  // rendu) : le HTML envoyé contient le produit. Produit inconnu : 404. API
  // injoignable : la page s'affiche et charge la fiche elle-même.
  const product = await loadProduct(slug).catch(() => undefined);
  if (product === null) notFound();
  // Marketplace cachée : la fiche s'ouvre dans le site de sa boutique (liens
  // déjà partagés, campagnes WhatsApp). Boutique non publique : 404.
  if (!MARKETPLACE_PUBLIC && product) {
    const vendor = product.vendor ? await loadShop(product.vendor.slug).catch(() => null) : null;
    if (!vendor) notFound();
    const path = `/produits/${encodeURIComponent(product.slug)}`;
    redirect(absoluteShopUrl(vendor.slug, path) ?? shopUrl(vendor.slug, path));
  }
  return <ProductDetailsView slug={slug} initialProduct={product} />;
}
