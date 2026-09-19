'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import { popularCategories } from '@/src/data/homeContent';

// Modelled on Cosmika/cosmetic04's "Popular Categories" widget: a row of
// circular category thumbnails, name + product count below each. 6 items on
// desktop — the template's own items_laptop tier, which is what actually
// renders at real desktop widths (its items:7 tier only kicks in past
// ~1600px, wider than this site's 1430px container ever reaches).
const PopularCategoriesCircles = () => {
  return (
    <section className="py-10 md:py-14 bg-white border-b border-[#eee]">
      <div className="site-container px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Catégories Populaires</h2>
        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={10}
          slidesPerView={3}
          breakpoints={{
            640: { slidesPerView: 4, spaceBetween: 15 },
            1024: { slidesPerView: 6, spaceBetween: 16 },
          }}
        >
          {popularCategories.map((cat) => (
            <SwiperSlide key={cat.id}>
              <Link href={`/boutique?categories=${cat.id}`} className="group flex flex-col items-center text-center">
                <span
                  className="relative block w-full aspect-square rounded-full overflow-hidden mb-4"
                  style={{ backgroundColor: cat.bgColor }}
                >
                  <Image
                    src={cat.image}
                    alt={cat.name}
                    fill
                    sizes="(max-width: 768px) 33vw, 14vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                </span>
                <span className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                  {cat.name}
                </span>
                <span className="text-sm text-body mt-0.5">{cat.count} Produits</span>
              </Link>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
};

export default PopularCategoriesCircles;
