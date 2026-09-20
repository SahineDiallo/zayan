'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import { useCategoryTree } from '@/src/hooks/useCategoryTree';
import { Skeleton } from '@/src/components/ui/skeleton';

// Modelled on Cosmika/cosmetic04's "Popular Categories" widget: a row of
// circular category thumbnails, name + product count below each. 6 items on
// desktop — the template's own items_laptop tier, which is what actually
// renders at real desktop widths (its items:7 tier only kicks in past
// ~1600px, wider than this site's 1430px container ever reaches).
//
// Categories, images and counts come straight from the real taxonomy
// (GET /api/categories/tree/) so this always matches whatever the vendor
// dashboard's category manager currently has — no separate hardcoded list
// to fall out of sync again.
const FALLBACK_IMAGES = [
  '/template06/categories/cat01.jpg',
  '/template06/categories/cat02.jpg',
  '/template06/categories/cat03.jpg',
  '/template06/categories/cat04.jpg',
  '/template06/categories/cat05.jpg',
  '/template06/categories/cat06.jpg',
  '/template/categories/cat-07.jpg',
  '/template/categories/cat-08.jpg',
];
const BG_COLORS = ['#c5c0e9', '#ebc6c0', '#ebd8ca', '#c1e5d7', '#b2dce8', '#98c1dd', '#f3d6e3', '#d9e3b8'];

const PopularCategoriesCircles = () => {
  const { categories, isLoading } = useCategoryTree();
  const roots = categories.filter((c) => c.is_active);

  if (!isLoading && roots.length === 0) return null;

  return (
    <section className="py-10 md:py-14 bg-white border-b border-[#eee]">
      <div className="site-container px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Catégories Populaires</h2>
        {isLoading ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-3">
                <Skeleton className="w-full aspect-square rounded-full" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        ) : (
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
            {roots.map((cat, i) => (
              <SwiperSlide key={cat.pkId}>
                <Link href={`/boutique?categories=${cat.slug}`} className="group flex flex-col items-center text-center">
                  <span
                    className="relative block w-full aspect-square rounded-full overflow-hidden mb-4"
                    style={{ backgroundColor: BG_COLORS[i % BG_COLORS.length] }}
                  >
                    <Image
                      src={cat.image || FALLBACK_IMAGES[i % FALLBACK_IMAGES.length]}
                      alt={cat.name}
                      fill
                      sizes="(max-width: 768px) 33vw, 14vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                  </span>
                  <span className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                    {cat.name}
                  </span>
                  <span className="text-sm text-body mt-0.5">{cat.product_count} Produits</span>
                </Link>
              </SwiperSlide>
            ))}
          </Swiper>
        )}
      </div>
    </section>
  );
};

export default PopularCategoriesCircles;
