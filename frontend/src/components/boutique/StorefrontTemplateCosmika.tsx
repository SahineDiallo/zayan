'use client';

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

// The "Cosmika" theme — modelled on the purchased Cosmika/cosmetic02 WooCommerce
// demo: hero carousel, category showcase, promo + new-arrivals carousels, a
// two-banner split, a spotlight banner, featured products, vendor-authored
// testimonials, then the trust badges + contact strip. Every section is
// optional and hides itself when the vendor hasn't filled in that data, so a
// brand-new shop with just a logo still renders cleanly.
const StorefrontTemplateCosmika = ({ vendor }: { vendor: Vendor }) => {
  const { categories } = useVendorCategories(vendor.slug);
  const shopLink = useShopHref();

  const { products: promoProducts, isLoading: loadingPromo } = useProducts('', {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0,
    sortBy: 'featured', promo: true, vendor: vendor.slug,
  });
  const { products: newProducts, isLoading: loadingNew } = useProducts('', {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0,
    sortBy: 'newest', vendor: vendor.slug,
  });

  const hasHero = vendor.banners.length > 0 || hasRealImage(vendor.banner);
  const splitBanners = vendor.banners.slice(0, 2);

  return (
    <div>
      {/* Hero */}
      <section className="relative h-[360px] w-full overflow-hidden bg-[#f8f8f8] md:h-[480px]">
        {hasHero ? (
          <VendorBannerCarousel vendor={vendor} priority />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#f7d9e6] to-[#fbeaf1]" />
        )}
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-end px-4 pb-12 text-center">
          {hasRealImage(vendor.logo) && (
            <div className="relative mb-4 h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-white md:h-20 md:w-20">
              <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />
            </div>
          )}
          <h1 className="max-w-2xl text-3xl font-bold text-white md:text-5xl">
            {vendor.storefront_headline || vendor.name}
          </h1>
          {vendor.storefront_subheadline && (
            <p className="mt-3 max-w-lg text-sm text-white/85 md:text-base">{vendor.storefront_subheadline}</p>
          )}
          <Link
            href={shopLink('/boutique')}
            className="mt-6 inline-block rounded-full bg-white px-7 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-white/90"
          >
            Découvrir
          </Link>
        </div>
      </section>

      {/* Category showcase — real categories from this vendor's own products */}
      {categories.length > 0 && (
        <section className="site-container px-4 py-10 md:py-14">
          <SectionHeading title="Nos catégories" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-6 md:gap-6 lg:grid-cols-8">
            {categories.map((cat) => (
              <Link
                key={cat.pkId}
                href={shopLink(`/boutique?categories=${cat.slug}`)}
                className="group flex flex-col items-center gap-2.5 text-center"
              >
                <span className="relative h-16 w-16 overflow-hidden rounded-full border border-[#eee] bg-[#f8f8f8] transition-colors group-hover:border-primary md:h-20 md:w-20">
                  {cat.image && <Image src={cat.image} alt={cat.name} fill sizes="80px" className="object-cover" />}
                </span>
                <span className="line-clamp-1 text-xs font-medium text-foreground transition-colors group-hover:text-primary md:text-sm">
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
          <SectionHeading eyebrow="Offres du moment" title="En promotion" href={shopLink('/boutique')} />
          <ProductRow products={promoProducts.slice(0, 10)} />
        </section>
      )}

      {/* Two-banner split */}
      {splitBanners.length === 2 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {splitBanners.map((banner) => (
              <div key={banner.id} className="group relative h-[220px] overflow-hidden rounded-[5px] md:h-[300px]">
                <Image
                  src={banner.image}
                  alt=""
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 z-10 flex items-end bg-black/25 p-6">
                  <Link href={shopLink('/boutique')} className="text-sm font-semibold text-white underline underline-offset-4">
                    Découvrir
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* New arrivals carousel */}
      {!loadingNew && newProducts.length > 0 && (
        <section className="site-container border-t border-[#eee] px-4 py-10 md:py-14">
          <SectionHeading eyebrow="Nouvelle collection" title="Nouveautés" href={shopLink('/boutique')} />
          <ProductRow products={newProducts.slice(0, 10)} />
        </section>
      )}

      {/* Spotlight banner — the vendor's single main banner, distinct from the rotating set above */}
      {hasRealImage(vendor.banner) && (
        <section className="relative h-[280px] overflow-hidden md:h-[380px]">
          <Image src={vendor.banner} alt="" fill className="object-cover" />
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/35 px-4 text-center">
            <h2 className="max-w-xl text-2xl font-bold text-white md:text-4xl">{vendor.name}</h2>
            <Link
              href={shopLink('/boutique')}
              className="mt-4 inline-block rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-foreground"
            >
              Voir la collection
            </Link>
          </div>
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

      {/* Testimonials — vendor-authored, not a real review system */}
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

export default StorefrontTemplateCosmika;
