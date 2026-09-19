'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Grid } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/grid';

import { useProducts } from '@/src/hooks/useFilteredProducts';
import { hasRealImage } from '@/src/lib/utils';
import { realPromo } from '@/src/lib/pricing';
import type { Product } from '@/src/lib/api';

// Modelled on Cosmika/cosmetic04's "Shop by Discounts!" widget: a promo panel
// on the left, a 2-row product grid-carousel on the right. The template's own
// data-settings JSON says items:3 desktop/2 laptop, but measuring the live
// template shows only 2 columns actually render at real desktop widths (its
// "3" tier needs a screen wider than ~1600px) — so 2 is the true desktop
// column count, giving each card ~25% of the row, matching the reference.
// List-style cards (thumbnail + details side by side), not the square cards
// used elsewhere on the page — that's the template's own distinction too.
const priceInfo = (product: Product) => {
  const promoVariant = product.variants?.find((v) => realPromo(v.price, v.promo_price) != null);
  const displayVariant = promoVariant ?? product.variants?.[0];
  const price = displayVariant ? Number(displayVariant.price) : Number(product.min_price);
  const promoPrice = displayVariant ? realPromo(displayVariant.price, displayVariant.promo_price) : null;
  return { price, promoPrice };
};

const ShopByDiscountsSection = () => {
  const { products, isLoading } = useProducts(null, {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0,
    sortBy: 'featured', promo: true,
  });

  if (!isLoading && products.length === 0) return null;

  const lowestPromo = products.reduce<number | null>((min, p) => {
    const { promoPrice } = priceInfo(p);
    if (promoPrice == null) return min;
    return min == null ? promoPrice : Math.min(min, promoPrice);
  }, null);

  return (
    <section className="py-10 md:py-14 border-b border-[#eee]">
      <div className="site-container px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Offres du Moment !</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Left promo panel — static banner image (same pattern as
              PromoBannerStrip: a real asset, not a seeded-product photo,
              since local product data has no real images uploaded yet). */}
          <div className="relative min-h-[320px] rounded-[5px] overflow-hidden bg-[#f7e3e8] p-8 flex flex-col justify-center">
            <Image
              src="/template06/hero/main-banner01.jpg"
              alt=""
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-cover"
            />
            <div className="relative z-10">
              <h3 className="text-2xl font-bold text-foreground mb-1">Ventes Flash Beauté</h3>
              {lowestPromo != null && (
                <>
                  <p className="text-sm text-body">À partir de</p>
                  <p className="text-3xl font-bold text-foreground mt-1">{lowestPromo.toLocaleString('fr-FR')} FCFA</p>
                </>
              )}
              <Link href="/boutique?promo=1" className="inline-block mt-4 text-sm font-semibold underline underline-offset-4 text-foreground">
                Acheter maintenant
              </Link>
            </div>
          </div>

          {/* Right — 2-row product grid-carousel, spanning 2 of the 3 columns
              so the promo panel above stays a narrow 1/3 rather than 1/2.
              min-w-0 is load-bearing: a grid item defaults to min-width:auto,
              which lets its content (the swiper's internal slide-width math)
              push it wider than its track instead of being clipped to it. */}
          <div className="md:col-span-2 min-w-0 w-full overflow-hidden">
          <Swiper
            modules={[Navigation, Grid]}
            navigation
            grid={{ rows: 2, fill: 'row' }}
            spaceBetween={12}
            slidesPerView={1}
            breakpoints={{
              640: { slidesPerView: 2 },
            }}
            className="!pb-0"
          >
            {products.slice(0, 24).map((product) => {
              const { price, promoPrice } = priceInfo(product);
              return (
                <SwiperSlide key={product.pkId} style={{ height: 'auto' }}>
                  <Link
                    href={`/produits/${product.slug}`}
                    className="flex gap-3 items-center border border-[#e0e0e0] rounded-[5px] p-3 h-full group hover:border-primary transition-colors"
                  >
                    <div className="relative w-[30%] aspect-square shrink-0 bg-[#f8f8f8] rounded overflow-hidden">
                      {hasRealImage(product.image) && (
                        <Image src={product.image!} alt={product.name} fill sizes="120px" className="object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors">
                        {product.name}
                      </h3>
                      <div className="mt-1.5">
                        {promoPrice != null ? (
                          <>
                            <span className="text-body text-xs line-through mr-1.5">{price.toLocaleString('fr-FR')} FCFA</span>
                            <span className="text-foreground text-sm font-semibold">{promoPrice.toLocaleString('fr-FR')} FCFA</span>
                          </>
                        ) : (
                          <span className="text-foreground text-sm font-semibold">{price.toLocaleString('fr-FR')} FCFA</span>
                        )}
                      </div>
                      <span className="inline-block mt-1 text-xs font-semibold underline underline-offset-4 text-foreground group-hover:text-primary transition-colors">
                        Ajouter au panier
                      </span>
                    </div>
                  </Link>
                </SwiperSlide>
              );
            })}
          </Swiper>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ShopByDiscountsSection;
