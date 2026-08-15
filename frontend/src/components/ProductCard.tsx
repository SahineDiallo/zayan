// src/components/ProductCard.tsx
'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

interface Product {
  pkId: string;
  slug: string;
  name: string;
  image: string | null;
  min_price: number;
}

interface ProductCardProps {
  product: Product;
  index?: number; // Optional index for lazy loading strategy
}

export default function ProductCard({ product, index = 0 }: ProductCardProps) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  
  // Default placeholder image
  const defaultImage = '/cate12.jpg';
  
  // Construct image URL - handle both absolute and relative URLs
  const getImageUrl = (image: string | null) => {
    if (!image) return defaultImage;
    
    // If it's already a full URL, use it
    if (image.startsWith('http://') || image.startsWith('https://')) {
      return image;
    }
    
    // If it's a relative path starting with /media/, assume it's from Django
    if (image.startsWith('/media/')) {
      return `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}${image}`;
    }
    
    // Otherwise, return as is
    return image;
  };

  const imageUrl = getImageUrl(product.image);
  const showPlaceholder = imageUrl === defaultImage || imageError;

  // Determine if this image should be lazy loaded
  // First 4-6 products load eagerly (above the fold), rest are lazy
  const shouldLazyLoad = index >= 6;

  return (
    <div className="group relative bg-white rounded-sm overflow-hidden border border-gray-200/10 hover:shadow-sm transition-all duration-300 hover:border-gray-300">
      <Link href={`/produits/${product.slug}`} className="block">
        <div className="relative aspect-3/4 overflow-hidden bg-linear-to-br from-gray-50 to-gray-100">
          
          {/* Loading Skeleton - shown until image loads */}
          {!imageLoaded && !showPlaceholder && (
            <div className="absolute inset-0 bg-gray-200 animate-pulse">
              <div className="absolute inset-0 -translate-x-full animate-shimmer bg-linear-to-r from-transparent via-white/20 to-transparent" />
            </div>
          )}
          
          {!showPlaceholder ? (
            <Image 
              src={imageUrl} 
              alt={product.name} 
              fill 
              className={`object-cover group-hover:scale-105 transition-all duration-500 ${
                imageLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              loading={shouldLazyLoad ? 'lazy' : 'eager'}
              priority={!shouldLazyLoad}
              quality={85}
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setImageError(true);
                setImageLoaded(true);
              }}
            />
          ) : (
            // Beautiful placeholder with icon
            <div className="relative w-full h-full flex flex-col items-center justify-center p-6">
              <Image 
              src={defaultImage} 
              alt={product.name} 
              fill 
              className={`object-cover group-hover:scale-105 transition-all duration-500 ${
                imageLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              loading={shouldLazyLoad ? 'lazy' : 'eager'}
              priority={!shouldLazyLoad}
              quality={85}
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setImageError(true);
                setImageLoaded(true);
              }}
            />
            </div>
          )}
          
          {/* Overlay on hover */}
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors duration-300"></div>
        </div>
      </Link>
      
      <div className="py-2 md:py-3">
        <p className="text-xs text-gray-500 mb-1 uppercase tracking-wider">Cosmétiques</p>
        <Link href={`/produits/${product.slug}`}>
          <h3 className="font-medium text-gray-900 group-hover:text-primary transition-colors duration-200 line-clamp-3">
            {product.name}
          </h3>
        </Link>
        <div className="mt-1 md:mt-4 flex items-center justify-between">
          <p className="font-bold text-lg md:text-xl text-gray-900">
            {product.min_price?.toLocaleString('fr-FR')} FCFA
          </p>
          <button 
            className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-primary text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-primary/90"
            aria-label={`Voir le produit ${product.name}`}
          >
            Voir produit
          </button>
        </div>
      </div>
    </div>
  );
}