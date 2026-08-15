'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// Define the slider items
const sliderItems = [
  {
    id: 1,
    mobileImage: '/banner_zayan_3.jpg',
    desktopImage: '/banner_zayan_3.jpg',
    alt: 'Soins coréens - Sénégal',
    title: 'Premier Slider',
    subtitle: 'Sous-titre 1',
    description: 'Description du premier slider',
    ctaText: 'Découvrir',
    ctaLink: '/boutique',
    secondaryCtaText: 'Voir plus',
    secondaryCtaLink: '/collection',
    promoText: '30%',
    promoSubtext: 'Off',
  },
  {
    id: 2,
    mobileImage: '/banner_zayan.jpg', // Change to your second image
    desktopImage: '/banner_zayan.jpg', // Change to your second image
    alt: 'Second banner',
    title: 'Deuxième Slider',
    subtitle: 'Sous-titre 2',
    description: 'Description du deuxième slider',
    ctaText: 'Explorer',
    ctaLink: '/categorie',
    secondaryCtaText: 'En savoir plus',
    secondaryCtaLink: '/about',
    promoText: 'Nouveau',
    promoSubtext: 'Arrivage',
  },
  {
    id: 3,
    mobileImage: '/Banner.jpg', // Change to your third image
    desktopImage: '/Banner.jpg', // Change to your third image
    alt: 'Third banner',
    title: 'Troisième Slider',
    subtitle: 'Sous-titre 3',
    description: 'Description du troisième slider',
    ctaText: 'Acheter',
    ctaLink: '/produits',
    secondaryCtaText: 'Contact',
    secondaryCtaLink: '/contact',
    promoText: 'Promo',
    promoSubtext: 'Spéciale',
  },
];

const HeroSection = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);

  // Auto slide functionality
  useEffect(() => {
    if (!isAutoPlaying) return;

    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % sliderItems.length);
    }, 5000); // Change slide every 5 seconds

    return () => clearInterval(interval);
  }, [isAutoPlaying]);

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % sliderItems.length);
  };

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev - 1 + sliderItems.length) % sliderItems.length);
  };

  const goToSlide = (index: number) => {
    setCurrentSlide(index);
  };

  const currentItem = sliderItems[currentSlide];

  return (
    <section 
      className="relative"
      onMouseEnter={() => setIsAutoPlaying(false)}
      onMouseLeave={() => setIsAutoPlaying(true)}
    >
      {/* Mobile Slider */}
      <div className="md:hidden relative overflow-hidden">
        <div className="relative w-full h-auto">
          <Image
            src={currentItem.mobileImage}
            alt={currentItem.alt}
            width={1200}
            height={600}
            priority
            className="w-full h-auto object-contain transition-opacity duration-500"
            sizes="100vw"
            quality={85}
          />
        </div>

        {/* Mobile Navigation Dots */}
        <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-2 z-10">
          {sliderItems.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`w-2 h-2 rounded-full transition-all duration-300 ${
                index === currentSlide ? 'bg-white w-8' : 'bg-white/50'
              }`}
              aria-label={`Aller au slide ${index + 1}`}
            />
          ))}
        </div>
      </div>

      {/* Desktop Slider */}
      <div className="hidden md:block relative">
        {/* Background Image Container */}
        <div className="relative w-full">
          <div className="aspect-21/9 lg:aspect-21/8 relative">
            <Image
              src={currentItem.desktopImage}
              alt={currentItem.alt}
              fill
              priority
              className="object-cover transition-opacity duration-300"
              sizes="100vw"
              quality={85}
            />
            {/* Gradient overlay for text readability */}
            {/* <div className="absolute inset-0 bg-linear-to-r from-black/60 via-black/20 to-transparent" /> */}
          </div>
        </div>

        {/* Content Overlay */}
        <div className="absolute inset-0 z-10">
          <div className="container mx-auto px-4 h-full flex flex-col justify-between">
            
            {/* Top Content */}
            {/* <div className="pt-12 lg:pt-16">
              <motion.span
                key={`subtitle-${currentSlide}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="inline-block px-4 py-1.5 bg-primary/20 text-primary border border-primary/30 rounded-full text-sm font-bold tracking-widest uppercase mb-6 backdrop-blur-sm"
              >
                {currentItem.subtitle}
              </motion.span>
              
              <motion.h1
                key={`title-${currentSlide}`}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.1 }}
                className="text-5xl lg:text-6xl font-bold leading-[1.1] text-white mb-6 drop-shadow-lg max-w-xl"
              >
                <span className="block text-white">{currentItem.title}</span>
                <span className="bg-clip-text text-transparent bg-linear-to-r from-primary to-rose-500">
                  {currentItem.description}
                </span>
              </motion.h1>

              <motion.p
                key={`desc-${currentSlide}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.2 }}
                className="text-white/90 text-lg mb-8 max-w-md font-light leading-relaxed"
              >
                {currentItem.description}
              </motion.p>
            </div> */}

            {/* Bottom CTA Buttons */}
            {/* <motion.div
              key={`buttons-${currentSlide}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="pb-12 lg:pb-16"
            >
              <div className="flex gap-4">
                <Button
                  asChild
                  size="lg"
                  className="bg-primary hover:bg-primary/90 text-white rounded-full px-10 py-4 text-lg shadow-lg hover:shadow-xl transition-all duration-300"
                >
                  <Link href={currentItem.ctaLink}>{currentItem.ctaText}</Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="bg-white/10 hover:bg-white/20 text-white border-white/30 backdrop-blur-sm rounded-full px-10 py-4 text-lg hover:scale-105 transition-all duration-300"
                >
                  <Link href={currentItem.secondaryCtaLink}>{currentItem.secondaryCtaText}</Link>
                </Button>
              </div>
            </motion.div> */}
          </div>
        </div>

        {/* Desktop Navigation Arrows */}
        <button
          onClick={prevSlide}
          className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-black/30 hover:bg-black/50 rounded-full flex items-center justify-center text-white backdrop-blur-sm transition-all duration-300 hover:scale-110"
          aria-label="Slide précédent"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        
        <button
          onClick={nextSlide}
          className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 bg-black/30 hover:bg-black/50 rounded-full flex items-center justify-center text-white backdrop-blur-sm transition-all duration-300 hover:scale-110"
          aria-label="Slide suivant"
        >
          <ChevronRight className="w-6 h-6" />
        </button>

        {/* Desktop Navigation Dots */}
        <div className="absolute bottom-8 left-0 right-0 flex justify-center gap-3 z-20">
          {sliderItems.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`w-3 h-3 rounded-full transition-all duration-300 ${
                index === currentSlide ? 'bg-white w-10' : 'bg-white/50 hover:bg-white/80'
              }`}
              aria-label={`Aller au slide ${index + 1}`}
            />
          ))}
        </div>

        {/* Promo Badge */}
        <motion.div
          key={`promo-${currentSlide}`}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="absolute top-12 right-12 lg:top-16 lg:right-16 bg-linear-to-br from-rose-500 to-pink-600 text-white w-28 h-28 lg:w-32 lg:h-32 rounded-full flex flex-col items-center justify-center text-center shadow-2xl z-20 border-2 border-white/20"
        >
          <span className="text-xs font-bold uppercase tracking-wider">Jusqu&apos;à</span>
          <span className="text-4xl lg:text-5xl font-bold leading-none mt-1">{currentItem.promoText}</span>
          <span className="text-xs font-bold uppercase tracking-wider mt-1">{currentItem.promoSubtext}</span>
        </motion.div>
      </div>
    </section>
  );
};

export default HeroSection;