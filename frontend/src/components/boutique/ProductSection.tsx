import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { Product } from '@/src/store/slices/productSlice';
import Image from 'next/image';
import Link from 'next/link';

interface ProductSectionProps {
  title: string;
  products: Product[];
  viewAllLink?: string;
  variant?: 'default' | 'featured';
}

const ProductSection = ({ title, products, viewAllLink, variant = 'default' }: ProductSectionProps) => {
  if (products.length === 0) return null;
    console.log(`Rendering ProductSection: ${title} with ${products.length} products.`);
  return (
    <section className="mb-10">
      {/* Section Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="font-serif text-xl md:text-2xl font-medium">{title}</h2>
        {viewAllLink && (
          <Link
            href={viewAllLink}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors group"
          >
            Voir tout
            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        )}
      </div>

      {/* Products Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
        {products.slice(0, variant === 'featured' ? 4 : 5).map((product, index) => (
          <motion.div
            key={product.pkId}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: index * 0.05 }}
          >
            <Link
              href={`/produits/${product.pkId}`}
              className="group block"
            >
              {/* Product Image - Tall ratio */}
              <div className={`relative overflow-hidden rounded-xl bg-secondary mb-3 ${
                variant === 'featured' ? 'aspect-3/4' : 'aspect-2/3'
              }`}>
                <Image
                  fill
                  src={product.image}
                  alt={product.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                
                {/* Badges */}
                <div className="absolute top-2 left-2 flex flex-col gap-1">
                  {product.isNew && (
                    <span className="px-2 py-0.5 bg-foreground text-background text-[10px] font-medium rounded-full">
                      NEW
                    </span>
                  )}
                  {product.badge && (
                    <span className="px-2 py-0.5 bg-accent text-accent-foreground text-[10px] font-medium rounded-full">
                      {product.badge}
                    </span>
                  )}
                  {product.isBestSeller && (
                    <span className="px-2 py-0.5 bg-primary text-primary-foreground text-[10px] font-medium rounded-full">
                      TOP
                    </span>
                  )}
                </div>

                {/* Quick Add Button */}
                <button className="absolute bottom-2 right-2 w-8 h-8 bg-background/90 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 transition-all duration-300 hover:bg-background shadow-sm">
                  <span className="text-lg">+</span>
                </button>
              </div>

              {/* Product Info */}
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {product.category}
                </p>
                <h3 className="text-sm font-medium line-clamp-2 group-hover:text-primary transition-colors">
                  {product.name}
                </h3>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">
                    {product.min_price?.toFixed(0)} CFA
                  </span>
                  {product.originalPrice && (
                    <span className="text-xs text-muted-foreground line-through">
                      {product?.originalPrice.toFixed(0)} CFA
                    </span>
                  )}
                </div>
                {/* Rating */}
                {product.rating && (
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-amber-500">★</span>
                    <span className="text-xs text-muted-foreground">
                      {product.rating} ({product.reviewCount})
                    </span>
                  </div>
                )}
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default ProductSection;
