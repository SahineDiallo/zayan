// app/boutiques/[slug]/page.tsx
//
// Accueil du site d'une boutique : les sections composées par le marchand
// dans « Mon site » (spec §5), rendues par le serveur pour être indexées,
// avec la fiche « Store » (JSON-LD) de la boutique.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ShopLink } from '@/src/components/boutique/ShopSiteContext';
import StorefrontPageView from '@/src/components/storefront/StorefrontPageView';
import { ShopNameProvider } from '@/src/components/storefront/ShopName';
import { loadStorefront } from '@/src/lib/storefront/load';
import { loadShop, shopDescription, shopPageMetadata, storeJsonLd } from '@/src/lib/shopSite';

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  return shopPageMetadata(slug, { path: '/', description: shopDescription });
}

export default async function ShopHomePage({ params }: PageProps) {
  const { slug } = await params;
  const [vendor, storefront] = await Promise.all([loadShop(slug), loadStorefront(slug)]);
  if (!vendor) notFound();

  return (
    <ShopNameProvider name={vendor.name}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: storeJsonLd(vendor) }} />
      {storefront && storefront.sections.length > 0 ? (
        <StorefrontPageView page={storefront} />
      ) : (
        // Accueil indisponible (API en erreur) : la page Boutique reste accessible.
        <section className="site-container px-4 py-24 text-center">
          <h1 className="font-heading text-3xl md:text-4xl">{vendor.name}</h1>
          <ShopLink
            href="/boutique"
            className="mt-8 inline-flex min-h-12 items-center bg-[var(--brand)] px-7 font-semibold text-[var(--on-brand)] [border-radius:var(--radius-button)]"
          >
            Voir les produits
          </ShopLink>
        </section>
      )}
    </ShopNameProvider>
  );
}
