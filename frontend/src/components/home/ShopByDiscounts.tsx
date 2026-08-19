'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation, Grid } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/grid';
import { discountProducts } from '@/src/data/homeContent';
import CountdownTimer from './CountdownTimer';

const ShopByDiscounts = () => {
  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="site-container px-4">
        <div className="flex items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">Meilleures offres du jour</h2>
          <Link href="/boutique" className="text-sm font-semibold text-foreground underline underline-offset-4 whitespace-nowrap">
            Voir tous les produits
          </Link>
        </div>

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
          {discountProducts.map((product) => {
            const discountPct = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
            return (
              <SwiperSlide key={product.id + product.name}>
                <Link href="/boutique" className="flex gap-4 p-4 border border-[#eee] rounded-lg h-full">
                  <div className="relative w-24 h-24 shrink-0 bg-[#f8f8f8] rounded-md overflow-hidden">
                    <Image src={product.image} alt={product.name} fill sizes="96px" className="object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-foreground line-clamp-2 mb-1.5">{product.name}</h3>
                    <div className="flex items-center gap-0.5 mb-1.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`w-3.5 h-3.5 ${i < product.rating ? 'fill-star text-star' : 'text-[#e0e0e0]'}`} />
                      ))}
                    </div>
                    <p className="mb-2">
                      {discountPct > 0 && (
                        <span className="text-body text-sm line-through mr-2">{product.originalPrice.toLocaleString('fr-FR')} FCFA</span>
                      )}
                      <span className="text-foreground text-base font-semibold">{product.price.toLocaleString('fr-FR')} FCFA</span>
                    </p>
                    <CountdownTimer targetDate={product.targetDate} />
                    <span className="mt-2 inline-block text-xs font-semibold underline underline-offset-4 text-foreground">
                      Ajouter au panier
                    </span>
                  </div>
                </Link>
              </SwiperSlide>
            );
          })}
        </Swiper>
      </div>
    </section>
  );
};

export default ShopByDiscounts;
