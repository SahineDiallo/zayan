'use client';

import Image from 'next/image';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import { hasRealImage } from '@/src/lib/utils';
import type { Vendor } from '@/src/hooks/useVendor';

interface VendorBannerCarouselProps {
  vendor: Vendor;
  priority?: boolean;
}

// Renders vendor.banners (the new multi-image list) as a rotating carousel,
// matching HeroSection.tsx's exact Swiper config (Autoplay + Pagination
// dots, no arrows). Falls back to a single static image of the legacy
// Vendor.banner field when a vendor hasn't uploaded any of the new ones yet,
// so existing vendors render identically post-rollout, and to nothing at
// all if neither exists.
const VendorBannerCarousel = ({ vendor, priority }: VendorBannerCarouselProps) => {
  const banners = vendor.banners;

  if (banners.length > 0) {
    return (
      <Swiper
        modules={[Autoplay, Pagination]}
        autoplay={{ delay: 5000, disableOnInteraction: false }}
        pagination={{ clickable: true }}
        slidesPerView={1}
        spaceBetween={0}
        loop={banners.length > 1}
        className="w-full h-full [&_.swiper-pagination-bullet-active]:bg-white"
      >
        {banners.map((banner, index) => (
          <SwiperSlide key={banner.id}>
            <div className="relative w-full h-full">
              <Image
                src={banner.image}
                alt=""
                fill
                priority={priority && index === 0}
                className="object-cover"
              />
            </div>
          </SwiperSlide>
        ))}
      </Swiper>
    );
  }

  if (hasRealImage(vendor.banner)) {
    return (
      <div className="relative w-full h-full">
        <Image src={vendor.banner} alt="" fill priority={priority} className="object-cover" />
      </div>
    );
  }

  return null;
};

export default VendorBannerCarousel;
