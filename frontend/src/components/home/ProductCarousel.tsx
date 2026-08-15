'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';

import type { HomeProduct } from '@/src/data/homeContent';
import CountdownTimer from './CountdownTimer';

interface ProductCarouselProps {
  title: string;
  products: HomeProduct[];
  eyebrow?: string;
}

const ProductCarousel = ({ title, products, eyebrow }: ProductCarouselProps) => {
  return (
    <section className="py-10 md:py-14">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between mb-6">
          <div>
            {eyebrow && <p className="text-xs font-semibold uppercase tracking-wide text-primary mb-1">{eyebrow}</p>}
            <h2 className="text-2xl md:text-3xl font-bold text-foreground">{title}</h2>
          </div>
          <Link href="/boutique" className="hidden sm:inline text-sm font-semibold text-primary hover:underline">
            Voir tout
          </Link>
        </div>

        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={20}
          slidesPerView={1.3}
          breakpoints={{
            480: { slidesPerView: 2.2 },
            768: { slidesPerView: 3.2 },
            1024: { slidesPerView: 4 },
            1280: { slidesPerView: 5 },
          }}
        >
          {products.map((product) => {
            const discountPct = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
            return (
              <SwiperSlide key={`${title}-${product.id}-${product.name}`}>
                <Link href="/boutique" className="group block border border-[#eee] rounded-md overflow-hidden hover:shadow-md transition-shadow">
                  <div className="relative aspect-square bg-[#f8f8f8] overflow-hidden">
                    {discountPct > 0 && (
                      <span className="absolute top-2 left-2 z-10 bg-primary text-white text-xs font-semibold px-2 py-1 rounded">
                        -{discountPct}%
                      </span>
                    )}
                    <Image
                      src={product.image}
                      alt={product.name}
                      fill
                      sizes="(max-width: 768px) 50vw, 20vw"
                      className="object-cover group-hover:opacity-0 transition-opacity duration-300"
                    />
                    <Image
                      src={product.hoverImage}
                      alt=""
                      fill
                      sizes="(max-width: 768px) 50vw, 20vw"
                      className="object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                    />
                  </div>
                  <div className="p-3">
                    <h3 className="text-sm font-medium text-foreground line-clamp-2 min-h-10 group-hover:text-primary transition-colors">
                      {product.name}
                    </h3>
                    <div className="flex items-center gap-0.5 mt-1.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${i < product.rating ? 'fill-star text-star' : 'text-[#e0e0e0]'}`}
                        />
                      ))}
                    </div>
                    <div className="mt-2 mb-3">
                      {discountPct > 0 && (
                        <span className="text-body text-sm line-through mr-2">${product.originalPrice}</span>
                      )}
                      <span className="text-discount text-base font-bold">${product.price}</span>
                    </div>
                    <CountdownTimer targetDate={product.targetDate} />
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

export default ProductCarousel;
