// components/product/ProductCard.tsx
'use client';

import { Product } from '@/src/store/slices/productSlice';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';

interface ProductCardProps {
  product: Product;
  index?: number;
}

const ProductCard = ({ product, index = 0 }: ProductCardProps) => {
  // Safely extract category name
  const getCategoryName = () => {
    if (typeof product.category === 'string') {
      return product.category;
    } else if (product.category && typeof product.category === 'object') {
      // If category is an object, extract the name
      return product.category.name || 'Uncategorized';
    }
    return 'Uncategorized';
  };

  // Safely get image URL
  const getImageUrl = () => {
    if (typeof product.image === 'string' && product.image) {
      // Check if it's a relative path
      if (product.image.startsWith('/')) {
        // If it's a media URL from Django
        if (product.image.startsWith('/media/')) {
          const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
          return `${apiUrl}${product.image}`;
        }
        // For other relative paths
        return product.image;
      }
      return product.image;
    }
    return '/images/product-placeholder.png';
  };

  // Safely get price
  const getPrice = () => {
    if (typeof product.price === 'number') {
      return product.price;
    } else if (typeof product.min_price === 'number') {
      return product.min_price;
    }
    return 0;
  };

  // Safely get original price
  const getOriginalPrice = () => {
    if (typeof product.originalPrice === 'number') {
      return product.originalPrice;
    }
    return undefined;
  };

  // Get product slug for URL
  const getProductSlug = () => {
    return product.slug || product.pkId;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay: index * 0.1 }}
      className="product-card group cursor-pointer rounded-md"
    >
      <Link href={`/produits/${getProductSlug()}`} className="block">
        {/* Image Container */}
        <div className="relative aspect-square overflow-hidden bg-[#F2ECE0] rounded-none">
          <Image
            src={getImageUrl()}
            alt={product.name || 'Product image'}
            className="w-full h-full object-cover object-bottom transition-transform duration-500 group-hover:scale-105"
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            onError={(e) => {
              // Fallback to placeholder if image fails to load
              const img = e.currentTarget as HTMLImageElement;
              img.src = '/images/product-placeholder.png';
            }}
          />
          
          {/* Badges */}
          {product.badge && (
            <span className="absolute top-3 left-3 bg-[#fdcdca] text-accent-foreground px-2 py-1 rounded-full text-xs font-medium z-10">
              {product.badge}
            </span>
          )}
          {product.isNew && (
            <span className="absolute top-3 left-3 bg-primary text-primary-foreground px-2 py-1 rounded-full text-xs font-medium z-10">
              Nouveau
            </span>
          )}
          {product.isBestSeller && (
            <span className="absolute top-3 right-3 bg-[#2a241c] text-background px-2 py-1 rounded-full text-xs font-medium z-10">
              Best-seller
            </span>
          )}

          {/* Quick Add Button */}
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            whileHover={{ scale: 1.02 }}
            className="absolute bottom-3 left-3 right-3 bg-[#2a241c] text-background py-2.5 rounded-full text-sm font-medium opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 z-10"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              // Handle add to cart logic here
              console.log('Add to cart:', product.name);
            }}
          >
            Ajouter au panier
          </motion.button>
        </div>

        {/* Product Info */}
        <div className="py-4 bg-transparent">
          <p className="text-md text-muted-foreground tracking-wide mb-1">
            {getCategoryName()}
          </p>
          <h3 className="font-serif uppercase text-sm font-light mb-1 line-clamp-2 hover:text-primary transition-colors">
            {product.name || 'Unnamed Product'}
          </h3>
          <p className="text-sm font-light text-muted-foreground mb-2 line-clamp-2">
            {product.description || ''}
          </p>

          {/* Price */}
          <div className="flex items-center gap-2">
            <span className="font-light text-lg">{getPrice().toFixed(0)} CFA</span>
            {getOriginalPrice() && (
              <span className="text-sm text-muted-foreground line-through">
                {getOriginalPrice()!.toFixed(0)} CFA
              </span>
            )}
          </div>
        </div>
      </Link>
    </motion.div>
  );
};

export default ProductCard;