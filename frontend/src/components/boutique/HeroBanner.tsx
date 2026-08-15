'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight, Package } from 'lucide-react'; // Changed icons to be more relevant
import { Button } from '@/src/components/ui/button';
import { useState, useEffect } from 'react';

// Data for the LEFT side (Previously Quick Links, now Image Categories)
const leftCategories = [
  { 
    name: 'Nouveautés', 
    image: '/new.webp', // Using banner as placeholder, replace with category image
    slug: 'nouveautes', 
    href: '/boutique/nouveautes'
  },
  { 
    name: 'Meilleures Ventes', 
    image: '/new2.webp', // Using banner as placeholder, replace with category image
    slug: 'best-sellers', 
    href: '/boutique/meilleures-ventes'
  },
  { 
    name: 'Offres Spéciales', 
    image: '/new43.webp', // Using banner as placeholder, replace with category image
    slug: 'offres', 
    href: '/boutique/promotions'
  },
];

// Data for the RIGHT side (Brand Images)
const brandImages = [
  { name: 'COSRX', image: '/cate2.jpg', slug: 'cosrx' },
  { name: 'SKIN1004', image: '/cate3.jpg', slug: 'skin1004' },
  { name: 'BEAUTY OF JOSEON', image: '/cate12.jpg', slug: 'beauty-of-joseon' },
];

// Banner slides data
const bannerSlides = [
  {
    id: 1,
    title: 'Collection Été',
    subtitle: "Jusqu'à",
    highlight: '60%',
    description: 'Sur une sélection de soins',
    buttonText: 'Découvrir',
    buttonLink: '/boutique/promotions',
    image: '/banner_zayan_3.jpg', 
    gradient: 'from-primary/30 to-accent/20',
  },
  {
    id: 2,
    title: 'Nouvelle Collection',
    subtitle: 'Découvrez',
    highlight: 'K-Beauty',
    description: 'Les meilleurs soins coréens',
    buttonText: 'Explorer',
    buttonLink: '/boutique/nouveautes',
    image: '/banner_zayan.jpg',
    gradient: 'from-accent/30 to-primary/20',
  },
  {
    id: 3,
    title: 'Livraison Gratuite',
    subtitle: 'À partir de',
    highlight: '50 000 FCFA',
    description: 'Partout au Sénégal',
    buttonText: 'Voir les conditions',
    buttonLink: '/livraison',
    image: '/Banner.jpg',
    gradient: 'from-secondary/30 to-primary/20',
  },
];

const HeroBanner = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  // Auto-advance slides
  useEffect(() => {
    if (isPaused) return;

    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % bannerSlides.length);
    }, 5000);

    return () => clearInterval(interval);
  }, [isPaused]);

  const handleImageError = (name: string) => {
    setImageErrors(prev => ({ ...prev, [name]: true }));
  };

  // Common styling for side column items to ensure identical look
  const sideItemClasses = "group relative flex-1 min-h-0 rounded-sm border border-transparent hover:border-border/20 hover:shadow-lg transition-all duration-300 overflow-hidden bg-secondary";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 mb-4 lg:mt-5">
      
      {/* --- LEFT COLUMN: Image Categories --- */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5 }}
        className="hidden lg:flex lg:col-span-2 flex-col gap-4 h-full"
      >
        {leftCategories.map((item, index) => (
          <Link
            key={item.slug}
            href={item.href}
            className={sideItemClasses}
          >
            {!imageErrors[item.name] ? (
              <div className="relative w-full h-full">
                <Image
                  src={item.image}
                  alt={item.name}
                  fill
                  sizes="(max-width: 1024px) 16vw, 16vw"
                  className="object-cover opacity-80 group-hover:opacity-100 group-hover:scale-110 transition-all duration-500"
                  onError={() => handleImageError(item.name)}
                />
              </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-linear-to-br from-rose-100 to-gray-100">
                <span className="text-2xl md:text-3xl font-bold text-foreground/50">
                  {item.name.charAt(0)}
                </span>
              </div>
            )}
            
            <div className="absolute inset-0 bg-linear-to-t from-foreground/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <span className="absolute bottom-3 left-4 text-xs md:text-sm font-semibold text-foreground/90 group-hover:text-background transition-colors duration-300 z-10 drop-shadow-sm">
              {item.name}
            </span>
          </Link>
        ))}
      </motion.div>

      {/* --- CENTER: Main Banner Slider --- */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="lg:col-span-7 h-full"
      >
        <div 
          className="relative h-50 md:h-75 lg:h-87.5 rounded-xl md:rounded-lg overflow-hidden"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          {/* Slides */}
          {bannerSlides.map((slide, index) => (
            <motion.div
              key={slide.id}
              initial={{ opacity: 0 }}
              animate={{ 
                opacity: currentSlide === index ? 1 : 0,
                scale: currentSlide === index ? 1 : 1.05
              }}
              transition={{ duration: 0.5 }}
              className="absolute inset-0 bg-gray-100 h-full"
              style={{ 
                pointerEvents: currentSlide === index ? 'auto' : 'none',
                zIndex: currentSlide === index ? 1 : 0
              }}
            >
              <Image
                src={slide.image}
                alt={slide.title}
                fill
                className="object-cover"
                priority={index === 0}
              />
              <div className={`absolute inset-0 bg-linear-to-br ${slide.gradient}`} />
            </motion.div>
          ))}
          
          {/* Slide Indicators */}
          <div className="absolute bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 flex gap-2 md:gap-3 z-10">
            {bannerSlides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrentSlide(i)}
                className={`h-2 md:h-3 rounded-full transition-all duration-300 ${
                  i === currentSlide 
                    ? 'bg-foreground w-8 md:w-12' 
                    : 'bg-foreground/30 hover:bg-foreground/50 w-2 md:w-3'
                }`}
                aria-label={`Aller au slide ${i + 1}`}
              />
            ))}
          </div>
        </div>

        {/* Quick Links - Mobile Only (Retained for mobile view) */}
        <div className="lg:hidden grid grid-cols-3 gap-3 mt-4">
          {leftCategories.map((link) => (
            <Link
              key={link.slug}
              href={link.href}
              className={`flex flex-col items-center justify-center p-4 rounded-lg bg-muted hover:shadow-md transition-all duration-300 min-h-[80px]`}
            >
              <span className="font-medium text-sm text-center text-foreground">
                {link.name}
              </span>
            </Link>
          ))}
        </div>
      </motion.div>

      {/* --- RIGHT COLUMN: Brand Images --- */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="lg:col-span-3 h-full"
      >
        <div className="flex flex-col gap-4 md:gap-4 h-full">
          {brandImages.map((brand, index) => (
            <Link
              key={brand.name}
              href={`/boutique?search=${brand.slug}`}
              className={sideItemClasses}
            >
              {!imageErrors[brand.name] ? (
                <div className="relative w-full h-full">
                  <Image
                    src={brand.image}
                    alt={brand.name}
                    fill
                    sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 20vw"
                    className="object-cover opacity-80 group-hover:opacity-100 group-hover:scale-110 transition-all duration-500"
                    onError={() => handleImageError(brand.name)}
                  />
                </div>
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-linear-to-br from-primary/10 to-accent/10">
                  <span className="text-2xl md:text-3xl font-bold text-foreground/50">
                    {brand.name.charAt(0)}
                  </span>
                </div>
              )}
              
              <div className="absolute inset-0 bg-linear-to-t from-foreground/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              <span className="absolute bottom-3 left-4 text-xs md:text-sm font-semibold text-foreground/90 group-hover:text-background transition-colors duration-300 z-10 drop-shadow-sm">
                {brand.name}
              </span>
            </Link>
          ))}
        </div>
      </motion.div>

    </div>
  );
};

export default HeroBanner;