'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';

const heroSlides = [
  {
    id: 1,
    eyebrow: 'HOTTEST BEAUTY TRENDS',
    title: 'Shop Best Skin Kit Makeup',
    subtitle: 'Limited time offer!',
    price: 39,
    originalPrice: 49,
    image: '/template/hero/main-banner01.jpg',
  },
  {
    id: 2,
    eyebrow: 'NEW COLLECTION',
    title: 'Discover Your Natural Glow',
    subtitle: 'Weekend Sale!',
    price: 45,
    originalPrice: 60,
    image: '/template/hero/main-banner02.jpg',
  },
];

const tallCard = { id: 1, title: 'Get Gorgeous Now!', subtitle: 'Weekend Sale!', discount: '25%', image: '/template/hero/cms-banner01.jpg' };
const stackedCards = [
  { id: 2, title: 'Compact', subtitle: 'Top Deals!', discount: '15%', image: '/template/hero/cms-banner02.jpg' },
  { id: 3, title: 'Foundation', subtitle: 'New Offer!', discount: '35%', image: '/template/hero/cms-banner03.jpg' },
];

const HeroSection = () => {
  return (
    <section className="container mx-auto px-4 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4">
        <Swiper
          modules={[Autoplay, Pagination]}
          autoplay={{ delay: 5000, disableOnInteraction: false }}
          pagination={{ clickable: true }}
          slidesPerView={1}
          spaceBetween={0}
          loop
          className="rounded-lg overflow-hidden w-full [&_.swiper-pagination-bullet-active]:bg-foreground"
        >
          {heroSlides.map((slide) => (
            <SwiperSlide key={slide.id}>
              <div className="relative bg-[#f7d9e6] h-[300px] md:h-[404px] flex items-center overflow-hidden">
                <Image src={slide.image} alt={slide.title} fill className="object-cover" priority={slide.id === 1} />
                <div className="relative z-10 px-6 md:px-10 max-w-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-foreground/70 mb-2">{slide.eyebrow}</p>
                  <h1 className="text-[19px] leading-[23px] md:text-[29px] md:leading-[35px] font-bold text-foreground mb-2">{slide.title}</h1>
                  <p className="text-xs text-foreground/80 mb-2">{slide.subtitle}</p>
                  <p className="mb-4">
                    <span className="text-2xl font-bold text-foreground">${slide.price}.00</span>
                    <span className="text-sm text-foreground/50 line-through ml-2">${slide.originalPrice}.00</span>
                  </p>
                  <Link href="/boutique" className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-6 py-3 rounded-md">
                    Shop Now
                  </Link>
                </div>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>

        <div className="grid grid-cols-2 gap-4 md:grid-rows-2 md:h-[404px]">
          <Link
            href="/boutique"
            className="relative col-span-2 md:col-span-1 md:row-span-2 h-[180px] md:h-auto rounded-lg overflow-hidden flex items-start p-5 group"
          >
            <Image src={tallCard.image} alt={tallCard.title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" />
            <div className="relative z-10">
              <h3 className="text-xl font-bold text-foreground">{tallCard.title}</h3>
              <p className="text-xs text-foreground/70 mb-1">{tallCard.subtitle}</p>
              <p className="text-2xl font-bold text-foreground">{tallCard.discount}</p>
              <span className="text-xs font-semibold underline text-foreground">Shop Now</span>
            </div>
          </Link>

          {stackedCards.map((card) => (
            <Link
              key={card.id}
              href="/boutique"
              className="relative h-[140px] md:h-auto rounded-lg overflow-hidden flex items-start p-5 group"
            >
              <Image src={card.image} alt={card.title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" />
              <div className="relative z-10">
                <h3 className="text-xl font-bold text-foreground">{card.title}</h3>
                <p className="text-xs text-foreground/70 mb-1">{card.subtitle}</p>
                <p className="text-2xl font-bold text-foreground">{card.discount}</p>
                <span className="text-xs font-semibold underline text-foreground">Shop Now</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
