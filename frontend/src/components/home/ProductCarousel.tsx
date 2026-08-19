'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, Heart, Star } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';

import type { HomeProduct } from '@/src/data/homeContent';
import CountdownTimer from './CountdownTimer';

interface ProductCarouselProps {
  title: string;
  products: HomeProduct[];
  categoryTabs?: { label: string; href: string }[];
}

const ProductCarousel = ({ title, products, categoryTabs }: ProductCarouselProps) => {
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
            const key = `${title}-${product.id}-${product.name}`;
            const discountPct = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
            const isWishlisted = wishlisted.has(key);
            return (
              <SwiperSlide key={key}>
                <Link href="/boutique" className="group block overflow-hidden border border-[#e0e0e0] rounded-[5px]">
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
                    <span
                      className="absolute top-11 right-2 z-10 w-7 h-7 rounded-full bg-white shadow flex items-center justify-center md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                      aria-hidden="true"
                    >
                      <Eye className="w-3.5 h-3.5 text-foreground" />
                    </span>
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
                  <div className="relative p-3 pb-14 overflow-hidden">
                    <CountdownTimer targetDate={product.targetDate} />
                    <h3 className="text-sm font-medium text-foreground line-clamp-2 min-h-10 mt-2 group-hover:text-primary transition-colors">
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
                    <div className="mt-2">
                      {discountPct > 0 && (
                        <span className="text-body text-sm line-through mr-2">{product.originalPrice.toLocaleString('fr-FR')} FCFA</span>
                      )}
                      <span className="text-foreground text-base font-semibold">{product.price.toLocaleString('fr-FR')} FCFA</span>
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
      </div>
    </section>
  );
};

export default ProductCarousel;
