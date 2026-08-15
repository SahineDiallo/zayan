'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import Image from 'next/image';
import { Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';

interface Category {
  pkId: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
}

interface CategoryPillsProps {
  categories: Category[];
  activeCategory?: string;
  isLoading?: boolean;
}

export default function CategoryPills({ 
  categories, 
  activeCategory,
  isLoading 
}: CategoryPillsProps) {
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  
  // Helper to hide scrollbars without using the conflicting Tailwind plugin utility
  const hideScrollbarStyle = {
    msOverflowStyle: 'none' as const,
    scrollbarWidth: 'none' as const,
    '&::WebkitScrollbar': {
      display: 'none',
    },
  };

  // Define the image loader
  // Next.js passes the src (e.g., '/media/categories/nouveaute.jpg') here.
  // We simply prepend your API URL.
  const imageLoader = ({ src }: { src: string }) => {
    // If it's already a full URL, return it as is
    if (src.startsWith('http')) return src;
    // Prepend the Django backend URL
    return `${process.env.NEXT_PUBLIC_URL || 'http://127.0.0.1:8000'}${src}`;
  };

  const handleImageError = (pkId: string) => {
    console.error(`Image failed to load for category PK ID: ${pkId}`);
    setImageErrors((prev) => ({ ...prev, [pkId]: true }));
  };

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="mb-8 md:mb-12">
        {/* Apply hideScrollbarStyle here as well */}
        <div className="flex justify-between gap-2 overflow-x-auto pb-4" style={hideScrollbarStyle}>
          {[...Array(6)].map((_, i) => (
            <div 
              key={i} 
              className="flex flex-col items-center gap-2 shrink-0"
            >
              <div className="w-24 h-24 md:w-38 md:h-38 rounded-full bg-muted animate-pulse" />
              <div className="h-4 w-20 bg-muted animate-pulse rounded-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!categories || categories.length === 0) {
    return null;
  }

  return (
    <div className="mb-8 md:mb-12">
      {/* Header */}
      <div className="flex items-center gap-2 mb-6">
        {/* Optional Title */}
      </div>
      
      <div 
        className="flex justify-between gap-2 overflow-x-auto p-4" 
        // REMOVED 'scrollbar-hide' class, added inline style instead
        style={hideScrollbarStyle}
      >
        {/* Category Pills */}
        {categories.map((category) => (
          <Link
            key={category.pkId}
            href={`/boutique/${category.slug}`}
            className="no-underline group shrink-0"
          >
            <motion.div
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="flex flex-col items-center gap-3"
            >
              {/* Circle Container */}
              <div 
                className={`relative w-30 h-30 md:w-38 md:h-38 rounded-full flex items-center justify-center overflow-hidden border-2 transition-all duration-300 shrink-0 ${
                  activeCategory === category.slug
                    ? 'border-rose-600 bg-rose-50 shadow-md scale-105'
                    : 'border-transparent bg-muted hover:border-rose-600/50 hover:bg-rose-50'
                }`}
              >
                {/* Check if image exists or hasn't errored out */}
                {category.image && !imageErrors[category.pkId] ? (
                  <Image
                    // Pass the relative path directly (e.g., /media/categories/nouveaute.jpg)
                    src={category.image}
                    alt={category.name}
                    fill
                    // USE THE LOADER PROP HERE
                    loader={imageLoader}
                    className="object-cover"
                    // Unoptimized is needed for external images unless using the loader correctly
                    // The loader prop handles optimization, so we don't strictly need unoptimized,
                    // but if you still get issues, add unoptimized here.
                    unoptimized={false} 
                    onError={() => handleImageError(category.pkId)}
                  />
                ) : (
                  /* Fallback Icon */
                  <div className="flex items-center justify-center w-full h-full bg-linear-to-br from-rose-200 to-gray-200 text-gray-400">
                    <ImageIcon className="w-8 h-8 md:w-10 md:h-10" />
                  </div>
                )}
              </div>

              {/* Title Text */}
              <span 
                className={`text-sm md:text-base font-medium whitespace-nowrap transition-colors text-center ${
                  activeCategory === category.slug 
                    ? 'text-rose-600 font-semibold' 
                    : 'text-foreground group-hover:text-rose-600'
                }`}
              >
                {category.name}
              </span>
            </motion.div>
          </Link>
        ))}
      </div>
    </div>
  );
}