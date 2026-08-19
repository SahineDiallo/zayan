'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import { popularCategories } from '@/src/data/homeContent';

const PopularCategories = () => {
  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">Catégories Populaires</h2>
          <Link href="/boutique" className="text-sm font-semibold text-foreground underline underline-offset-4 whitespace-nowrap">
            Voir toutes les catégories
          </Link>
        </div>
        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={16}
          slidesPerView={2}
          breakpoints={{
            480: { slidesPerView: 3, spaceBetween: 20 },
            768: { slidesPerView: 4 },
            1024: { slidesPerView: 6 },
          }}
        >
          {popularCategories.map((cat) => (
            <SwiperSlide key={cat.id}>
              <Link
                href={`/boutique?categories=${cat.id}`}
                className="relative flex flex-col items-center justify-end h-56 rounded-lg overflow-hidden p-4 group"
                style={{ backgroundColor: cat.bgColor }}
              >
                <Image
                  src={cat.image}
                  alt={cat.name}
                  fill
                  sizes="(max-width: 768px) 33vw, 16vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="relative z-10 text-base font-bold text-foreground">{cat.name}</span>
              </Link>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
};

export default PopularCategories;
