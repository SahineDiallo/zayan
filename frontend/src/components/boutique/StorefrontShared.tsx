'use client';

import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';

import Link from 'next/link';
import ShopProductCard from '@/src/components/shop/ShopProductCard';
import type { Product } from '@/src/lib/api';

// Shared between the richer storefront themes (Cosmika, Panorama, …) so the
// product-carousel markup and section-heading pattern stay in one place.

export const SectionHeading = ({ eyebrow, title, href }: { eyebrow?: string; title: string; href?: string }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      {eyebrow && <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-primary">{eyebrow}</p>}
      <h2 className="text-2xl font-bold text-foreground md:text-3xl">{title}</h2>
    </div>
    {href && (
      <Link href={href} className="whitespace-nowrap text-sm font-semibold text-foreground underline underline-offset-4">
        Voir tout
      </Link>
    )}
  </div>
);

export const ProductRow = ({ products }: { products: Product[] }) => (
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
    {products.map((product) => (
      <SwiperSlide key={product.pkId}>
        <ShopProductCard product={product} />
      </SwiperSlide>
    ))}
  </Swiper>
);
