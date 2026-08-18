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
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Catégories Populaires</h2>
        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={16}
          slidesPerView={3}
          breakpoints={{
            480: { slidesPerView: 4, spaceBetween: 20 },
            768: { slidesPerView: 5 },
            1024: { slidesPerView: 7 },
          }}
        >
          {popularCategories.map((cat) => (
            <SwiperSlide key={cat.id}>
              <Link href="/boutique" className="flex flex-col items-center text-center group">
                <div className="relative w-full aspect-square rounded-full overflow-hidden mb-3">
                  <Image src={cat.image} alt={cat.name} fill sizes="(max-width: 768px) 30vw, 184px" className="object-cover group-hover:scale-105 transition-transform duration-500" />
                </div>
                <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{cat.name}</h3>
                <p className="text-xs text-body">{cat.count} produits</p>
              </Link>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
};

export default PopularCategories;
