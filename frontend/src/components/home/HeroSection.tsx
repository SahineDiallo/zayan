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
    title: 'Révélez Votre Éclat',
    subtitle: "Révélez la beauté de chaque instant, célébrez votre éclat naturel et votre confiance.",
    image: '/hero/banner-1.jpg',
    align: 'left' as const,
    theme: 'dark' as const, // dark photo behind the text → white text
  },
  {
    id: 2,
    title: 'Affirmez Votre Éclat',
    subtitle: "Faites de chaque instant un chef-d'œuvre de lumière. Brillez sans limites.",
    image: '/hero/banner-2.jpg',
    align: 'left' as const,
    theme: 'dark' as const,
  },
  {
    id: 3,
    title: 'Prenez Soin de Votre Peau',
    subtitle: 'Des soins essentiels, pensés pour sublimer votre routine beauté au quotidien.',
    image: '/hero/banner-3.jpg',
    align: 'right' as const,
    theme: 'light' as const, // light photo behind the text → dark text
  },
];

const sideCards = [
  { id: 1, title: 'CC Crème Sans Huile', image: '/template06/hero/cms-banner01.jpg' },
  { id: 2, title: 'Réduction des Taches', image: '/template06/hero/cms-banner02.jpg' },
];

const HeroSection = () => {
  return (
    <section className="site-container px-4 py-6">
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
          {heroSlides.map((slide) => {
            const isDark = slide.theme === 'dark';
            const isRight = slide.align === 'right';
            return (
              <SwiperSlide key={slide.id}>
                <div className="relative bg-[#f7d9e6] h-[300px] md:h-[404px] flex items-center overflow-hidden">
                  <Image
                    src={slide.image}
                    alt={slide.title}
                    fill
                    className={`object-cover ${isRight ? 'object-[80%_center]' : 'object-[20%_center]'}`}
                    priority={slide.id === 1}
                  />
                  {isDark && (
                    <div
                      className={`absolute inset-0 ${
                        isRight ? 'bg-gradient-to-l' : 'bg-gradient-to-r'
                      } from-black/55 via-black/10 to-transparent`}
                    />
                  )}
                  <div
                    className={`relative z-10 px-6 md:px-10 max-w-[210px] md:max-w-sm ${
                      isRight ? 'ml-auto text-right' : ''
                    }`}
                  >
                    <h1
                      className={`text-2xl md:text-[32px] md:leading-[38px] font-bold mb-3 ${
                        isDark ? 'text-white' : 'text-foreground'
                      }`}
                    >
                      {slide.title}
                    </h1>
                    <p className={`text-xs md:text-sm mb-4 ${isDark ? 'text-white/85' : 'text-body'}`}>{slide.subtitle}</p>
                    <Link href="/boutique" className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-6 py-3 rounded-md whitespace-nowrap">
                      <span className="md:hidden">Acheter</span>
                      <span className="hidden md:inline">Acheter maintenant</span>
                    </Link>
                  </div>
                </div>
              </SwiperSlide>
            );
          })}
        </Swiper>

        <div className="hidden lg:grid grid-cols-1 grid-rows-2 gap-4 lg:h-[404px]">
          {sideCards.map((card) => (
            <Link
              key={card.id}
              href="/boutique"
              className="relative h-[140px] lg:h-auto rounded-lg overflow-hidden flex items-start p-5 group"
            >
              <Image src={card.image} alt={card.title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" />
              <div className="relative z-10">
                <h3 className="text-lg md:text-xl font-bold text-foreground mb-1">{card.title}</h3>
                <span className="text-xs font-semibold underline text-foreground">Acheter maintenant</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
