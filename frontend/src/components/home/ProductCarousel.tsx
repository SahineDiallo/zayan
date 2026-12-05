'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Heart } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';

import { useProducts, type Filters } from '@/src/hooks/useFilteredProducts';
import { hasRealImage } from '@/src/lib/utils';
import { realPromo } from '@/src/lib/pricing';
import { SkeletonProductCard } from '@/src/components/ui/skeleton';
import type { Product } from '@/src/lib/api';
import { shopUrl } from '@/src/lib/shopUrl';

interface ProductCarouselProps {
  title: string;
  sortBy?: Filters['sortBy'];
  categoryTabs?: { label: string; href: string }[];
}

const priceInfo = (product: Product) => {
  const promoVariant = product.variants?.find((v) => realPromo(v.price, v.promo_price) != null);
  const displayVariant = promoVariant ?? product.variants?.[0];
  const price = displayVariant ? Number(displayVariant.price) : Number(product.min_price);
  const promoPrice = displayVariant ? realPromo(displayVariant.price, displayVariant.promo_price) : null;
  const discountPct = promoPrice != null && price > 0 ? Math.round(((price - promoPrice) / price) * 100) : 0;
  return { price, promoPrice, discountPct };
};

const ProductCarousel = ({ title, sortBy = 'featured', categoryTabs }: ProductCarouselProps) => {
  const router = useRouter();
  const { products, isLoading } = useProducts(null, {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0, sortBy,
  });
  const [wishlisted, setWishlisted] = useState<Set<string>>(new Set());

  const toggleWishlist = (e: React.MouseEvent, key: string) => {
    e.preventDefault();
    e.stopPropagation();
    setWishlisted((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (!isLoading && products.length === 0) return null;

  return (
    <section className="py-10 md:py-14">
      <div className="site-container px-4">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">{title}</h2>
          <div className="flex items-center gap-5">
            {categoryTabs && (
              <ul className="hidden md:flex items-center gap-5 text-sm text-body">
                {categoryTabs.map((tab, i) => (
                  <li key={tab.label}>
                    <Link href={tab.href} className={i === 0 ? 'text-foreground underline underline-offset-4' : 'hover:text-foreground transition-colors'}>
                      {tab.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/boutique" className="text-sm font-semibold text-foreground underline underline-offset-4 whitespace-nowrap">
              Voir tous les produits
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonProductCard key={i} />
            ))}
          </div>
        ) : (
        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={16}
          slidesPerView={2}
          breakpoints={{
            480: { slidesPerView: 2.2, spaceBetween: 20 },
            768: { slidesPerView: 3.2 },
            1024: { slidesPerView: 4 },
            1280: { slidesPerView: 5 },
          }}
        >
          {products.map((product) => {
            const key = product.pkId;
            const { price, promoPrice, discountPct } = priceInfo(product);
            const isWishlisted = wishlisted.has(key);
            return (
              <SwiperSlide key={key}>
                <Link href={`/produits/${product.slug}`} className="group block overflow-hidden border border-[#e0e0e0] rounded-[5px]">
                  <div className="relative aspect-square bg-[#f8f8f8] overflow-hidden">
                    {discountPct > 0 && (
                      <span className="absolute top-2 left-2 z-10 bg-discount text-white text-xs font-semibold px-2 py-1 rounded">
                        -{discountPct}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => toggleWishlist(e, key)}
                      aria-label="Ajouter aux favoris"
                      aria-pressed={isWishlisted}
                      className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-white shadow flex items-center justify-center hover:scale-105 transition-transform md:opacity-0 md:group-hover:opacity-100"
                    >
                      <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-discount text-discount' : 'text-foreground'}`} />
                    </button>
                    {hasRealImage(product.image) && (
                      <Image
                        src={product.image!}
                        alt={product.name}
                        fill
                        sizes="(max-width: 768px) 50vw, 20vw"
                        className="object-cover transition-opacity duration-300"
                      />
                    )}
                  </div>
                  <div className="relative p-3 pb-14 overflow-hidden">
                    {product.vendor && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          router.push(shopUrl(product.vendor!.slug));
                        }}
                        className="block text-xs text-body uppercase tracking-wide mb-1 hover:text-primary transition-colors relative z-10"
                      >
                        {product.vendor.name}
                      </button>
                    )}
                    <h3 className="text-sm font-medium text-foreground line-clamp-2 min-h-10 group-hover:text-primary transition-colors">
                      {product.name}
                    </h3>
                    <div className="mt-2">
                      {promoPrice != null ? (
                        <>
                          <span className="text-body text-sm line-through mr-2">{price.toLocaleString('fr-FR')} FCFA</span>
                          <span className="text-foreground text-base font-semibold">{promoPrice.toLocaleString('fr-FR')} FCFA</span>
                        </>
                      ) : (
                        <span className="text-foreground text-base font-semibold">{price.toLocaleString('fr-FR')} FCFA</span>
                      )}
                    </div>
                    <span className="absolute left-3 right-3 bottom-3 block text-center bg-primary group-hover:bg-primary-dark transition-all duration-300 ease-out text-white text-sm font-semibold py-2.5 rounded-md md:opacity-0 md:translate-y-2 md:group-hover:opacity-100 md:group-hover:translate-y-0">
                      Ajouter au panier
                    </span>
                  </div>
                </Link>
              </SwiperSlide>
            );
          })}
        </Swiper>
        )}
      </div>
    </section>
  );
};

export default ProductCarousel;
