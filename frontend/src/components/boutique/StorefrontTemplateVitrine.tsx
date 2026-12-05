'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { CreditCard, MessageCircle, ShieldCheck, Star, Truck } from 'lucide-react';

import VendorBannerCarousel from './VendorBannerCarousel';
import VendorContactStrip from './VendorContactStrip';
import FeaturedProductCard from './FeaturedProductCard';
import { SectionHeading, ProductRow } from './StorefrontShared';
import { useShopHref } from './ShopSiteContext';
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

// The "Vitrine" theme — modelled on the purchased Cosmika/cosmetic05 demo.
// Its two signature moves: featured products right under the hero (before
// categories, unlike the other themes), and a live category-filter tab row
// driving the main carousel — an actual interactive feature the source demo
// only faked with static tabs. Finishes with a 3-banner "shop by" grid,
// where Cosmika has a 2-banner split and Panorama a banner-backed carousel.
const StorefrontTemplateVitrine = ({ vendor }: { vendor: Vendor }) => {
  const { categories } = useVendorCategories(vendor.slug);
  const shopLink = useShopHref();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const { products: filteredProducts, isLoading: loadingFiltered } = useProducts('', {
    search: '', page: 1, categories: activeCategory ? [activeCategory] : [], subcategories: [],
    minPrice: 0, maxPrice: 0, sortBy: 'featured', vendor: vendor.slug,
  });
  const { products: promoProducts, isLoading: loadingPromo } = useProducts('', {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0,
    sortBy: 'featured', promo: true, vendor: vendor.slug,
  });

  const hasHero = vendor.banners.length > 0 || hasRealImage(vendor.banner);
  const shopByBanners = vendor.banners.slice(0, 3);

  return (
    <div>
      {/* Hero */}
      <section className="relative h-[320px] w-full overflow-hidden bg-[#f8f8f8] md:h-[440px]">
        {hasHero ? (
          <VendorBannerCarousel vendor={vendor} priority />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#f7d9e6] to-[#fbeaf1]" />
        )}
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-end px-4 pb-10 text-center">
          {hasRealImage(vendor.logo) && (
            <div className="relative mb-3 h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-white md:h-16 md:w-16">
              <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />
            </div>
          )}
          <h1 className="max-w-2xl text-2xl font-bold text-white md:text-4xl">
            {vendor.storefront_headline || vendor.name}
          </h1>
          {vendor.storefront_subheadline && (
            <p className="mt-2 max-w-lg text-sm text-white/85">{vendor.storefront_subheadline}</p>
          )}
        </div>
      </section>

      {/* Featured products — right after the hero, this theme's own order */}
      {vendor.featured_products.length > 0 && (
        <section className="site-container px-4 py-10 md:py-14">
          <SectionHeading eyebrow="Sélection de la boutique" title="Nos coups de cœur" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {vendor.featured_products.map((product) => (
              <FeaturedProductCard key={product.pkId} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Category-filter tabs driving a live carousel */}
      {categories.length > 0 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-bold text-foreground md:text-3xl">Nos produits</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory(null)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  activeCategory === null ? 'border-primary bg-primary text-white' : 'border-[#e0e0e0] text-body hover:border-primary'
                }`}
              >
                Tous
              </button>
              {categories.slice(0, 6).map((cat) => (
                <button
                  key={cat.pkId}
                  type="button"
                  onClick={() => setActiveCategory(cat.slug)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    activeCategory === cat.slug ? 'border-primary bg-primary text-white' : 'border-[#e0e0e0] text-body hover:border-primary'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
          {!loadingFiltered && filteredProducts.length > 0 && <ProductRow products={filteredProducts.slice(0, 10)} />}
        </section>
      )}

      {/* Shop-by banner grid — up to 3 columns, Tailwind needs the literal class present */}
      {shopByBanners.length > 0 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <div
            className={`grid grid-cols-1 gap-4 ${
              shopByBanners.length === 1 ? 'md:grid-cols-1' : shopByBanners.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
            }`}
          >
            {shopByBanners.map((banner) => (
              <Link
                key={banner.id}
                href={shopLink('/boutique')}
                className="group relative block h-[240px] overflow-hidden rounded-[5px]"
              >
                <Image
                  src={banner.image}
                  alt=""
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 z-10 flex items-end bg-black/25 p-5">
                  <span className="text-sm font-semibold text-white underline underline-offset-4">Découvrir</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Promotions carousel */}
      {!loadingPromo && promoProducts.length > 0 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <SectionHeading eyebrow="À saisir" title="En promotion" href={shopLink('/boutique')} />
          <ProductRow products={promoProducts.slice(0, 10)} />
        </section>
      )}

      {/* Testimonials */}
      {vendor.testimonials.length > 0 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <SectionHeading title="Avis de nos clientes" />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {vendor.testimonials.map((testimonial) => (
              <div key={testimonial.id} className="rounded-[5px] border border-[#eee] p-5">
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

export default StorefrontTemplateVitrine;
