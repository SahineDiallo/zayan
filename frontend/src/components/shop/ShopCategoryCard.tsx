import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

interface Product {
  pkId: string;
  name: string;
  slug: string;
  image: string | null;
  min_price: number;
}

interface ShopCategoryCardProps {
  title: string;
  products: Product[];
  viewAllLink: string;
  viewAllText?: string;
}

const ShopCategoryCard = ({ 
  title, 
  products, 
  viewAllLink,
  viewAllText = "Découvrir plus"
}: ShopCategoryCardProps) => {
  // Only show 4 products
  const displayProducts = products.slice(0, 4);  // Changed from slice(-4) to slice(0, 4)
  
  if (displayProducts.length === 0) return null;

  // ✅ Improved image URL cleaner
  const getValidImageUrl = (url: string | null | undefined): string => {
    // 1. Handle missing images
    if (!url) {
      return '/images/default-product.png';
    }

    let cleanUrl = url;

    // 2. Fix duplicate /media/media/ issue
    if (cleanUrl.includes('/media/media/')) {
      cleanUrl = cleanUrl.replace('/media/media/', '/media/');
    }
    // 3. If it's already a full URL starting with http, return it
    if (cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) {
      return cleanUrl;
    }
    // 4. If it's a relative path, make it absolute
    const backendUrl = process.env.NEXT_PUBLIC_URL || 'http://localhost:8000';
    
    // Ensure proper path construction
    if (cleanUrl.startsWith('/')) {
      return `${backendUrl}${cleanUrl}`;
    } else {
      return `${backendUrl}/${cleanUrl}`;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4 }}
      className="bg-background rounded-sm p-5 shadow-none border border-gray-100/10 border-border/50 h-full flex flex-col"
    >
      {/* Header */}
      <h3 className="font-serif text-lg md:text-xl font-semibold text-foreground mb-4 line-clamp-3">
        {title}
      </h3>

      <div className="grid grid-cols-2 gap-3 flex-1">
        {displayProducts.map((product) => (
          <ProductImage
            key={product.pkId}
            product={product}
            getValidImageUrl={getValidImageUrl}
          />
        ))}
      </div>

      {/* Footer Link */}
      <Link
        href={viewAllLink}
        className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:text-primary/80 transition-colors font-medium group"
      >
        {viewAllText}
        <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
      </Link>
    </motion.div>
  );
};

// ✅ Separate component with error handling
const ProductImage = ({ 
  product, 
  getValidImageUrl 
}: { 
  product: Product; 
  getValidImageUrl: (url: string | null) => string;
}) => {
  const [imageError, setImageError] = useState(false);
  const imageUrl = getValidImageUrl(product.image);
  console.log('Product Image URL:', imageUrl);
  return (
    <Link
      href={`/produits/${product.slug}`}
      className="group block"
    >
      <div className="relative aspect-square rounded-sm overflow-hidden bg-secondary mb-2">
        {!imageError ? (
          <Image
            src={imageUrl}
            alt={product.name}
            fill
            unoptimized={true}
            sizes="(max-width: 768px) 50vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-300"
            onError={() => {
              console.error('Failed to load image:', imageUrl);
              setImageError(true);
            }}
          />
        ) : (
          // Fallback when image fails
          <div className="w-full h-full flex items-center justify-center bg-linear-to-br from-primary/10 to-accent/10">
            <span className="text-4xl">📦</span>
          </div>
        )}
      </div>
      <p className="text-xs md:text-sm text-foreground line-clamp-1 group-hover:text-primary transition-colors">
        {product.name}
      </p>
      <p className="text-xs text-muted-foreground mt-1">
        {typeof product.min_price === 'number' 
          ? product.min_price.toLocaleString('fr-FR')
          : product.min_price
        } FCFA
      </p>
    </Link>
  );
};

export default ShopCategoryCard;