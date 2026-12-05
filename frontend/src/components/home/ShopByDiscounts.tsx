'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Grid } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/grid';
import { useProducts } from '@/src/hooks/useFilteredProducts';
import { hasRealImage } from '@/src/lib/utils';
import { Skeleton } from '@/src/components/ui/skeleton';
import type { Product } from '@/src/lib/api';
import { shopUrl } from '@/src/lib/shopUrl';

const priceInfo = (product: Product) => {
  const promoVariant = product.variants?.find((v) => v.promo_price != null);
  const displayVariant = promoVariant ?? product.variants?.[0];
  const price = displayVariant ? Number(displayVariant.price) : Number(product.min_price);
  const promoPrice = displayVariant?.promo_price != null ? Number(displayVariant.promo_price) : null;
  const discountPct = promoPrice != null && price > 0 ? Math.round(((price - promoPrice) / price) * 100) : 0;
  return { price, promoPrice, discountPct };
};

const ShopByDiscounts = () => {
  const router = useRouter();
  const { products, isLoading } = useProducts(null, {
    search: '', page: 1, categories: [], subcategories: [], minPrice: 0, maxPrice: 0, sortBy: 'featured', promo: true,
  });

  if (!isLoading && products.length === 0) return null;

  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="site-container px-4">
        <div className="flex items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">Meilleures offres du jour</h2>
          <Link href="/boutique" className="text-sm font-semibold text-foreground underline underline-offset-4 whitespace-nowrap">
            Voir tous les produits
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex gap-4 p-4 border border-[#eee] rounded-lg">
                <Skeleton className="w-24 h-24 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 space-y-2 py-1">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : (
        <Swiper
          modules={[Navigation, Grid]}
          navigation
          spaceBetween={20}
          slidesPerView={1.15}
          grid={{ rows: 2, fill: 'row' }}
          breakpoints={{
            640: { slidesPerView: 2, grid: { rows: 2, fill: 'row' } },
            1024: { slidesPerView: 3, grid: { rows: 2, fill: 'row' } },
          }}
          className="!pb-1"
        >
          {products.map((product) => {
            const { price, promoPrice, discountPct } = priceInfo(product);
            return (
              <SwiperSlide key={product.pkId}>
                <Link href={`/produits/${product.slug}`} className="flex gap-4 p-4 border border-[#eee] rounded-lg h-full">
                  <div className="relative w-24 h-24 shrink-0 bg-[#f8f8f8] rounded-md overflow-hidden">
                    {hasRealImage(product.image) && (
                      <Image src={product.image!} alt={product.name} fill sizes="96px" className="object-cover" />
                    )}
                    {discountPct > 0 && (
                      <span className="absolute top-1 left-1 bg-discount text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">
                        -{discountPct}%
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    {product.vendor && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          router.push(shopUrl(product.vendor!.slug));
                        }}
                        className="block text-xs text-body uppercase tracking-wide hover:text-primary transition-colors relative z-10"
                      >
                        {product.vendor.name}
                      </button>
                    )}
                    <h3 className="text-sm font-semibold text-foreground line-clamp-2 mt-1 mb-2">{product.name}</h3>
                    <p>
                      {promoPrice != null && (
                        <span className="text-body text-sm line-through mr-2">{price.toLocaleString('fr-FR')} FCFA</span>
                      )}
                      <span className="text-foreground text-base font-semibold">{(promoPrice ?? price).toLocaleString('fr-FR')} FCFA</span>
                    </p>
                    <span className="mt-2 inline-block text-xs font-semibold underline underline-offset-4 text-foreground">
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

export default ShopByDiscounts;
