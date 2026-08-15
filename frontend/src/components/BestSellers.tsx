'use client';

import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { useAppSelector } from '../store/hook';
import ProductCard from './product/ProductCart';
import Link from 'next/link';

// Swiper
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';

// Swiper styles
import 'swiper/css';
import 'swiper/css/navigation';

const BestSellersSection = () => {
  const { bestSellers } = useAppSelector((state) => state.products);

  return (
    <section className="py-16 md:py-24 bg-[#fafafa] overflow-hidden">
      {/* ===== HEADER (CONSTRAINED) ===== */}
      <div className="max-w-4xl mx-auto px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-12"
        >
          <h1 className="mb-4 md:text-4xl lg:text-5xl font-medium">
            Nos Best-sellers
          </h1>
          <h4 className="text-body text-lg font-light">
            Les produits préférés de notre communauté, plébiscités pour leurs résultats exceptionnels.
          </h4>
        </motion.div>
      </div>

      {/* ===== FULL-WIDTH CAROUSEL ===== */}
      <div className="w-full">
        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={24}
          slidesPerView={1.2}
          centeredSlides={false}
          breakpoints={{
            640: {
              slidesPerView: 2.2,
            },
            1024: {
              slidesPerView: 3.2,
            },
            1280: {
              slidesPerView: 4.2,
            },
          }}
          className="px-4 md:px-8"
        >
          {bestSellers.map((product, index) => (
            <SwiperSlide key={product.id}>
              <ProductCard product={product} index={index} />
            </SwiperSlide>
          ))}
        </Swiper>
      </div>

      {/* ===== VIEW ALL ===== */}
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        className="text-center mt-12"
      >
        <Link
          href="/boutique"
          className="inline-flex uppercase items-center gap-2 text-lg font-medium border border-foreground px-6 py-3 rounded-sm hover:bg-foreground hover:text-background transition-all duration-300"
        >
          Voir tous les produits
          <ChevronRight className="w-4 h-4" />
        </Link>
      </motion.div>
    </section>
  );
};

export default BestSellersSection;
