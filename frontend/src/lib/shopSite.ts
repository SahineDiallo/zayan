// src/lib/shopSite.ts
//
// Côté serveur : données et métadonnées des pages du site d'une boutique
// (app/boutiques/[slug]/…). Chaque page est rendue par le serveur pour être
// indexée : titre, description, image d'aperçu (WhatsApp, Facebook…) et
// adresse de référence (canonique), toujours celle de lib/shopUrl.ts, quel
// que soit le chemin d'arrivée.

import type { Metadata } from 'next';
import { cache } from 'react';
import type { Vendor } from '@/src/hooks/useVendor';
import { getVendorStorefront } from '@/src/lib/api';
import { internationalPhone } from '@/src/lib/phone';
import { absoluteShopUrl } from '@/src/lib/shopUrl';
import { hasRealImage } from '@/src/lib/utils';

/**
 * La boutique (null si inconnue ou non publique). Un seul appel à l'API par
 * visite, partagé par la mise en page, la page et leurs métadonnées.
 */
export const loadShop = cache(getVendorStorefront);

/** Texte d'une ligne, coupé à `max` caractères sur une fin de mot. */
export function excerpt(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).trim()}…`;
}

/** Présentation de la boutique : son accroche, sa description, sinon une phrase générique. */
export function shopDescription(vendor: Vendor): string {
  const own = [vendor.storefront_subheadline, vendor.description, vendor.storefront_headline].find((t) => t?.trim());
  return excerpt(own || `Découvrez les produits de ${vendor.name} sur Zayan, la marketplace de cosmétiques du Sénégal.`);
}

/** Image d'aperçu : la bannière, à défaut la première bannière tournante, à défaut le logo. */
export function shopImage(vendor: Vendor): string | undefined {
  return [vendor.banner, vendor.banners?.[0]?.image, vendor.logo].find(hasRealImage);
}

/** Montant en francs CFA : « 1 500 FCFA », « Gratuite » pour une livraison à 0. */
export function formatFcfa(value: string | number, zeroLabel?: string): string {
  const amount = Number(value);
  if (!amount && zeroLabel) return zeroLabel;
  return `${amount.toLocaleString('fr-FR')} FCFA`;
}

interface ShopPage {
  /** Chemin dans le site de la boutique : « / », « /contact »… */
  path: string;
  /** Titre de la page, suivi du nom de la boutique ; absent pour l'accueil. */
  title?: string;
  description: (vendor: Vendor) => string;
}

/** Métadonnées complètes d'une page du site d'une boutique. */
export async function shopPageMetadata(slug: string, page: ShopPage): Promise<Metadata> {
  const vendor = await loadShop(slug);
  if (!vendor) return { title: 'Boutique introuvable | Zayan', robots: { index: false } };

  const title = page.title ? `${page.title} | ${vendor.name}` : `${vendor.name} | Boutique sur Zayan`;
  const shareTitle = page.title ? title : vendor.name;
  const description = excerpt(page.description(vendor));
  const url = absoluteShopUrl(vendor.slug, page.path);
  const image = shopImage(vendor);

  return {
    title: { absolute: title },
    description,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      type: 'website',
      url: url ?? undefined,
      siteName: vendor.name,
      locale: 'fr_SN',
      title: shareTitle,
      description,
      images: image ? [{ url: image, alt: vendor.name }] : undefined,
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title: shareTitle,
      description,
      images: image ? [image] : undefined,
    },
  };
}

/** Fiche schema.org « Store » de la boutique, en JSON-LD, pour son accueil. */
export function storeJsonLd(vendor: Vendor): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Store',
    name: vendor.name,
    url: absoluteShopUrl(vendor.slug) ?? undefined,
    description: shopDescription(vendor),
    image: shopImage(vendor),
    logo: hasRealImage(vendor.logo) ? vendor.logo : undefined,
    telephone: internationalPhone(vendor.phone) ?? undefined,
    areaServed: vendor.delivery_zones.length ? vendor.delivery_zones.map((z) => z.zone_name) : undefined,
  };
  // « < » échappé : un nom ou une description ne peut pas fermer la balise <script>.
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
