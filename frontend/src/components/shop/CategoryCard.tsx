'use client';

import { motion } from 'framer-motion';
import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

interface Category {
  pkId: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  children?: Category[];
}

interface CategoryCardsProps {
  categories?: Category[];
  onCategoryClick?: (slug: string) => void;
  activeCategory?: string;
  isLoading?: boolean;
}

// Default placeholder images for categories
const defaultCategoryImages: Record<string, string> = {
  'soins-du-visage': '/category-facial-care.jpg',
  'maquillage': '/category-makeup.jpg',
  'bain-et-corps': '/category-bath-body.jpg',
  'produits-cheveux': '/category-hair-care.jpg',
  'default': '/category-default.jpg',
};

const CategoryCards = ({ 
  categories = [], 
  onCategoryClick, 
  activeCategory,
  isLoading = false 
}: CategoryCardsProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  // Get category image with fallback
  const getCategoryImage = (category: Category) => {
    if (category.image) {
      return category.image;
    }
    
    // Try to match by slug
    const slug = category.slug.toLowerCase();
    for (const [key, image] of Object.entries(defaultCategoryImages)) {
      if (slug.includes(key)) {
        return image;
      }
    }
    
    return defaultCategoryImages.default;
  };

  // Handle category click
  const handleCategoryClick = (category: Category) => {
    if (onCategoryClick) {
      onCategoryClick(category.slug);
    }
  };

  if (isLoading) {
    return (
      <div className="relative">
        <div className="flex gap-4 overflow-x-auto scrollbar-hide pb-4">
          {[1, 2, 3, 4].map((index) => (
            <div key={index} className="shrink-0 w-40 md:w-48 animate-pulse">
              <div className="aspect-4/5 bg-secondary rounded-lg" />
              <div className="mt-3 space-y-2">
                <div className="h-4 bg-secondary rounded w-3/4" />
                <div className="h-3 bg-secondary rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!categories || categories.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">Aucune catégorie disponible</p>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Scroll Buttons - Show only on desktop when there are many categories */}
      {categories.length > 4 && (
        <>
          <button
            onClick={() => scroll('left')}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-background/80 backdrop-blur-sm border border-border rounded-full flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity -translate-x-5 md:flex"
            aria-label="Défiler à gauche"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            onClick={() => scroll('right')}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-10 w-10 h-10 bg-background/80 backdrop-blur-sm border border-border rounded-full flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity translate-x-5 md:flex"
            aria-label="Défiler à droite"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Categories Container */}
      <div
        ref={scrollRef}
        className="flex gap-2 md:gap-2 overflow-x-auto scrollbar-hide pb-4 -mx-4 px-2 md:mx-0 md:px-0"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {categories.map((category, index) => (
          <motion.div
            key={category.pkId}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: index * 0.1 }}
            className={`shrink-0 group cursor-pointer text-left transition-all ${
              activeCategory === category.slug ? 'ring-2 ring-primary ring-offset-2 rounded-none' : ''
            }`}
          >
            <Link 
              href={`/boutique?category=${category.slug}`}
              className="block"
              onClick={(e) => {
                e.preventDefault();
                handleCategoryClick(category);
              }}
            >
              <div className="relative w-40 md:w-48 lg:w-56 aspect-4/5 overflow-hidden bg-secondary rounded-none">
                <Image
                  src={getCategoryImage(category)}
                  alt={category.name}
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  sizes="(max-width: 768px) 160px, (max-width: 1024px) 192px, 224px"
                />
                <div className="absolute inset-0 bg-linear-to-t from-foreground/20 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                
                {/* Category badge */}
                <div className="absolute top-3 left-3 bg-background/90 backdrop-blur-sm px-2 py-1 rounded-full">
                  <span className="text-xs font-medium uppercase tracking-wider">
                    {category.children?.length || 0} produits
                  </span>
                </div>
              </div>
              
              <div className="mt-4">
                <h3 className="font-medium text-sm md:text-base uppercase tracking-wide line-clamp-1">
                  {category.name}
                </h3>
                {category.description && (
                  <p className="text-xs md:text-sm text-muted-foreground mt-1.5 line-clamp-2">
                    {category.description}
                  </p>
                )}
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

export default CategoryCards;