'use client';

import { useRef } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useAppSelector } from '../store/hook';
import ProductCard from './product/ProductCart';

const BundlesSection = () => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { bundles } = useAppSelector((state) => state.products);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 320;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  return (
    <section className="relative py-10 md:py-20 bg-secondary w-full overflow-hidden">
      
      {/* Header: Centered text, standard container for readability */}
      <div className="container mx-auto px-4 mb-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center"
        >
          <h1 className="mb-2 lg:mb-4 uppercase text-xl lg:text-4xl font-medium">Économisez avec nos Coffrets</h1>
          <h3 className="text-base lg:text-lg lg:max-w-2xl mx-auto font-light">
            Découvrez nos coffrets exclusifs pour une routine complète à prix réduit.
          </h3>
        </motion.div>
      </div>

      {/* Carousel Container: Full Width, Edge-to-Edge */}
      <div className="relative w-full">
        
        {/* Buttons: Contained inside the view (no negative margins) */}
        <button
          onClick={() => scroll('left')}
          className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 md:w-12 md:h-12 bg-white/90 backdrop-blur-sm text-foreground rounded-full shadow-lg flex items-center justify-center hover:bg-white transition-all hover:scale-110"
          aria-label="Précédent"
        >
          <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
        </button>
        <button
          onClick={() => scroll('right')}
          className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 md:w-12 md:h-12 bg-white/90 backdrop-blur-sm text-foreground rounded-full shadow-lg flex items-center justify-center hover:bg-white transition-all hover:scale-110"
          aria-label="Suivant"
        >
          <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
        </button>

        {/* Scroll List: Added pl-4 to prevent first card from touching screen edge */}
        <div
          ref={scrollRef}
          className="flex gap-6 overflow-x-auto pb-8 pl-4 md:pl-8 pr-20 scrollbar-hide snap-x snap-mandatory"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {bundles.map((product, index) => (
            <div
              key={product.pkId}
              className="shrink-0 w-72 md:w-80 snap-start"
            >
              <ProductCard product={product} index={index} />
            </div>
          ))}
        </div>
      </div>

      {/* View All Link: Standard container */}
      <div className="container mx-auto px-4 mt-8">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="text-center"
        >
          <Link
            href="/boutique/coffrets"
            className="inline-flex uppercase items-center gap-2 text-lg font-medium border border-foreground px-6 py-3 rounded-sm hover:bg-foreground hover:text-background transition-all duration-300"
          >
            Voir tous les coffrets
            <ChevronRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </div>

    </section>
  );
};

export default BundlesSection;