'use client';

import Image from 'next/image';
import Link from 'next/link';
import { CreditCard, MessageCircle, ShieldCheck, Star, Truck } from 'lucide-react';

import VendorBannerCarousel from './VendorBannerCarousel';
import VendorContactStrip from './VendorContactStrip';
import FeaturedProductCard from './FeaturedProductCard';
import { SectionHeading, ProductRow } from './StorefrontShared';
import { useMarketplaceHref } from './ShopSubdomainContext';
import { useProducts } from '@/src/hooks/useFilteredProducts';
import { useVendorCategories } from '@/src/hooks/useVendorCategories';
import { hasRealImage } from '@/src/lib/utils';
import type { Vendor } from '@/src/hooks/useVendor';

const TRUST_BADGES = [
  { icon: CreditCard, title: 'Paiement Wave', description: 'Rapide et sécurisé' },
  { icon: Truck, title: 'Livraison à Dakar', description: 'Coordonnée par Zayan' },
  { icon: MessageCircle, title: 'Support WhatsApp', description: 'On répond vite' },
  { icon: ShieldCheck, title: 'Boutique vérifiée', description: 'Approuvée par Zayan' },
];

// The "Panorama" theme — modelled on the purchased Cosmika/default WooCommerce
// demo. Where Cosmika centers everything over full-bleed photos, Panorama's
// signature moves are a split hero (image + text panel side by side) and a
// full-width banner sitting behind a product carousel. Same data sources as
// Cosmika (vendor banners/products/testimonials), different arrangement —
// every section still hides itself when the vendor hasn't filled that in.
const StorefrontTemplatePanorama = ({ vendor }: { vendor: Vendor }) => {
  const { categories } = useVendorCategories(vendor.slug);
  const marketplaceHref = useMarketplaceHref();

  const { products: promoProducts, isLoading: loadingPromo } = useProducts('', {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0,
    sortBy: 'featured', promo: true, vendor: vendor.slug,
  });
  const { products: newProducts, isLoading: loadingNew } = useProducts('', {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0,
    sortBy: 'newest', vendor: vendor.slug,
  });

  const hasHero = vendor.banners.length > 0 || hasRealImage(vendor.banner);

  return (
    <div>
      {/* Hero — split image / text panel */}
      <section className="grid grid-cols-1 md:grid-cols-2">
        <div className="relative h-[280px] md:h-[520px] bg-[#f8f8f8]">
          {hasHero ? (
            <VendorBannerCarousel vendor={vendor} priority />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#f7d9e6] to-[#fbeaf1]" />
          )}
        </div>
        <div className="flex flex-col items-start justify-center gap-4 bg-[#faf6f3] px-6 py-10 md:px-12 md:py-0">
          {hasRealImage(vendor.logo) && (
            <div className="relative h-14 w-14 overflow-hidden rounded-full border border-[#e0e0e0] md:h-16 md:w-16">
              <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />
            </div>
          )}
          <h1 className="text-3xl font-bold text-foreground md:text-5xl">
            {vendor.storefront_headline || vendor.name}
          </h1>
          {vendor.storefront_subheadline && (
            <p className="max-w-md text-sm text-body md:text-base">{vendor.storefront_subheadline}</p>
          )}
          <a
            href="#produits"
            className="mt-2 inline-block rounded-md bg-primary px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
          >
            Découvrir la boutique
          </a>
        </div>
      </section>

      {/* Category showcase — horizontal scroll of square tiles */}
      {categories.length > 0 && (
        <section className="site-container px-4 py-10 md:py-14">
          <SectionHeading title="Shop par catégorie" />
          <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory md:gap-5">
            {categories.map((cat) => (
              <Link
                key={cat.pkId}
                href={marketplaceHref(`/boutique?categories=${cat.slug}&vendor=${vendor.slug}`)}
                className="group relative h-40 w-32 shrink-0 snap-start overflow-hidden rounded-[8px] bg-[#f8f8f8] md:h-48 md:w-40"
              >
                {cat.image && (
                  <Image
                    src={cat.image}
                    alt={cat.name}
                    fill
                    sizes="160px"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                )}
                <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                <span className="absolute bottom-3 left-3 right-3 z-10 line-clamp-1 text-sm font-semibold text-white">
                  {cat.name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Promotions carousel */}
      {!loadingPromo && promoProducts.length > 0 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <SectionHeading eyebrow="À saisir" title="En promotion" href="#produits" />
          <ProductRow products={promoProducts.slice(0, 10)} />
        </section>
      )}

      {/* Banner-backed carousel — the theme's signature move */}
      {!loadingNew && newProducts.length > 0 && hasRealImage(vendor.banner) && (
        <section className="relative overflow-hidden py-10 md:py-14">
          <Image src={vendor.banner} alt="" fill className="object-cover" />
          <div className="absolute inset-0 z-10 bg-white/90" />
          <div className="site-container relative z-10 px-4">
            <SectionHeading eyebrow="Nouvelle collection" title="Nouveautés" href="#produits" />
            <ProductRow products={newProducts.slice(0, 10)} />
          </div>
        </section>
      )}
      {!loadingNew && newProducts.length > 0 && !hasRealImage(vendor.banner) && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <SectionHeading eyebrow="Nouvelle collection" title="Nouveautés" href="#produits" />
          <ProductRow products={newProducts.slice(0, 10)} />
        </section>
      )}

      {/* Featured products */}
      {vendor.featured_products.length > 0 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <SectionHeading eyebrow="Sélection de la boutique" title="Nos coups de cœur" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {vendor.featured_products.map((product) => (
              <FeaturedProductCard key={product.pkId} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Testimonials — a horizontal row of cards, distinct from Cosmika's grid */}
      {vendor.testimonials.length > 0 && (
        <section className="border-t border-[#eee] bg-[#faf6f3] py-10 md:py-14">
          <div className="site-container px-4">
            <SectionHeading title="Ce que disent nos clientes" />
          </div>
          <div className="flex gap-4 overflow-x-auto px-4 pb-2 snap-x snap-mandatory md:gap-5">
            {vendor.testimonials.map((testimonial) => (
              <div
                key={testimonial.id}
                className="w-72 shrink-0 snap-start rounded-[8px] border border-[#eee] bg-white p-5"
              >
                <div className="mb-3 flex gap-0.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-3.5 w-3.5 ${i < testimonial.rating ? 'fill-amber-400 text-amber-400' : 'text-[#e0e0e0]'}`}
                    />
                  ))}
                </div>
                <p className="text-sm leading-relaxed text-body">&ldquo;{testimonial.quote}&rdquo;</p>
                <p className="mt-3 text-sm font-semibold text-foreground">{testimonial.author_name}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {vendor.description && (
        <section className="site-container border-t border-[#eee] px-4 py-10 text-center">
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-body">{vendor.description}</p>
        </section>
      )}

      {/* Trust badges */}
      <section className="bg-[#f8f8f8] py-10">
        <div className="site-container grid grid-cols-2 gap-6 px-4 text-center md:grid-cols-4">
          {TRUST_BADGES.map((badge) => (
            <div key={badge.title}>
              <badge.icon className="mx-auto mb-2 h-6 w-6 text-primary" />
              <p className="text-sm font-semibold text-foreground">{badge.title}</p>
              <p className="mt-1 text-xs text-body">{badge.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="site-container px-4 py-8">
        <VendorContactStrip vendor={vendor} />
      </section>
    </div>
  );
};

export default StorefrontTemplatePanorama;
