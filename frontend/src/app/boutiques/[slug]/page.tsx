// app/boutiques/[slug]/page.tsx
//
// Vitrine publique d'une boutique, rendue par le serveur pour être indexée :
// la page envoyée contient déjà la boutique, la première page de ses produits,
// son titre, sa description, son image d'aperçu (WhatsApp, Facebook…), son
// adresse de référence (canonique) et une fiche « Store » lisible par Google.
//
// Servie à awa.zayan-sn.com (réécriture de proxy.ts) quand les sous-domaines
// sont en service, sinon à /boutiques/awa. L'adresse canonique est toujours
// celle de lib/shopUrl.ts, quel que soit le chemin d'arrivée.

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import StorefrontView from '@/src/components/boutique/StorefrontView';
import type { Vendor } from '@/src/hooks/useVendor';
import type { ProductsResponse } from '@/src/hooks/useFilteredProducts';
import { getProducts, getVendorStorefront } from '@/src/lib/api';
import { SHOP_HOST_HEADER, absoluteShopUrl } from '@/src/lib/shopUrl';
import { hasRealImage } from '@/src/lib/utils';

type PageProps = { params: Promise<{ slug: string }> };

// Un seul appel à l'API par visite, partagé par generateMetadata et la page.
const loadShop = cache(getVendorStorefront);

// Même requête que le premier affichage du catalogue dans le navigateur
// (VendorProductCatalog, filtres par défaut) : 24 produits, page 1.
const FIRST_PAGE = { page: 1, page_size: 24 };

/** Texte d'une ligne, coupé à `max` caractères sur une fin de mot. */
function excerpt(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).trim()}…`;
}

function shopDescription(vendor: Vendor): string {
  const own = [vendor.storefront_subheadline, vendor.description, vendor.storefront_headline].find((t) => t?.trim());
  return excerpt(own || `Découvrez les produits de ${vendor.name} sur Zayan, la marketplace de cosmétiques du Sénégal.`);
}

/** Image d'aperçu : la bannière, à défaut la première bannière tournante, à défaut le logo. */
function shopImage(vendor: Vendor): string | undefined {
  return [vendor.banner, vendor.banners?.[0]?.image, vendor.logo].find(hasRealImage);
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const vendor = await loadShop(slug);
  if (!vendor) return { title: 'Boutique introuvable | Zayan', robots: { index: false } };

  const title = `${vendor.name} | Boutique sur Zayan`;
  const description = shopDescription(vendor);
  const url = absoluteShopUrl(vendor.slug);
  const image = shopImage(vendor);

  return {
    title,
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: 'website',
      url: url ?? undefined,
      siteName: 'Zayan',
      locale: 'fr_SN',
      title: vendor.name,
      description,
      images: image ? [{ url: image, alt: vendor.name }] : undefined,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: vendor.name,
      description,
      images: image ? [image] : undefined,
    },
  };
}

/** Fiche schema.org « Store » de la boutique, en JSON-LD. */
function storeJsonLd(vendor: Vendor): string {
  const logo = hasRealImage(vendor.logo) ? vendor.logo : undefined;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: vendor.name,
    url: absoluteShopUrl(vendor.slug) ?? undefined,
    description: shopDescription(vendor),
    image: shopImage(vendor),
    logo,
    // Numéros au format sénégalais (771234567), déjà affichés sur la vitrine.
    telephone: vendor.phone ? `+221${vendor.phone}` : undefined,
    areaServed: vendor.delivery_zones.length ? vendor.delivery_zones.map((z) => z.zone_name) : undefined,
  };
  // « < » échappé : un nom ou une description ne peut pas fermer la balise <script>.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export default async function VendorStorefrontPage({ params }: PageProps) {
  const { slug } = await params;
  const vendor = await loadShop(slug);
  if (!vendor) notFound();

  const [initialProducts, requestHeaders] = await Promise.all([
    // Sans produits (API momentanément en erreur), la vitrine s'affiche quand
    // même : le catalogue les chargera dans le navigateur, comme avant.
    getProducts(undefined, { ...FIRST_PAGE, vendor: vendor.slug }).catch(() => null) as Promise<ProductsResponse | null>,
    headers(),
  ]);
  const onSubdomain = requestHeaders.get(SHOP_HOST_HEADER) === vendor.slug;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: storeJsonLd(vendor) }} />
      <StorefrontView vendor={vendor} initialProducts={initialProducts} onSubdomain={onSubdomain} />
    </>
  );
}
