// src/components/shop/ProductSection.tsx
'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import ProductCard from '@/src/components/ProductCard';

interface Product {
  pkId: string;
  slug: string;
  name: string;
  image: string | null;
  min_price: number;
  isNew?: boolean;
  isBestSeller?: boolean;
  originalPrice?: number;
}

interface ProductSectionProps {
  title: string;
  products: Product[];
  viewAllLink?: string;
  variant?: 'default' | 'featured';
}

export default function ProductSection({ 
  title, 
  products, 
  viewAllLink,
  variant = 'default'
}: ProductSectionProps) {
  
  if (!products || products.length === 0) {
    return null;
  }

  // Limit products shown in featured sections
  const displayProducts = variant === 'featured' 
    ? products.slice(0, 8) 
    : products;

  return (
    <section className="mb-12 md:mb-16">
      {/* Section Header */}
      {title && (
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-serif text-2xl md:text-3xl font-medium">
            {title}
          </h2>
          {viewAllLink && products.length > 8 && (
            <Link 
              href={viewAllLink}
              className="flex items-center gap-1 text-sm font-medium text-primary hover:text-primary/80 transition-colors"
            >
              Voir tout
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      )}

      {/* Products Grid */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-3"
      >
        {displayProducts.map((product, index) => (
          <motion.div
            key={product.pkId}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ 
              duration: 0.3, 
              delay: index * 0.05,
              ease: 'easeOut'
            }}
          >
            <ProductCard product={product} index={index} />
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}