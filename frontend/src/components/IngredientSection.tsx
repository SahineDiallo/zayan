'use client';

import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from './ui/button';

// Swiper
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';

// Styles
import 'swiper/css';
import 'swiper/css/navigation';

import ingredientBean from '../assets/1.webp';
import ingredientCentella from '../assets/2.webp';
import ingredientGalactomyces from '../assets/3.webp';
import ingredientBifida from '../assets/4.webp';

const ingredients = [
  {
    id: 'bean',
    name: 'Soja Fermenté',
    description: 'Riche en isoflavones pour une peau nourrie, lisse et éclatante.',
    image: ingredientBean,
    href: '/ingredients/soja',
  },
  {
    id: 'centella',
    name: 'Centella Asiatica',
    description: 'Propriétés apaisantes et régénératrices pour les peaux sensibles.',
    image: ingredientCentella,
    href: '/ingredients/centella',
  },
  {
    id: 'galactomyces',
    name: 'Galactomyces',
    description: 'Affine la texture de la peau et booste son éclat naturel.',
    image: ingredientGalactomyces,
    href: '/ingredients/galactomyces',
  },
  {
    id: 'bifida',
    name: 'Bifida',
    description: 'Renforce le microbiome cutané pour une barrière protectrice optimale.',
    image: ingredientBifida,
    href: '/ingredients/bifida',
  },
];

const IngredientsSection = () => {
  return (
    <section className="py-16 md:py-24 overflow-hidden">
      {/* ===== HEADER (CENTERED / CONSTRAINED) ===== */}
      <div className="max-w-3xl mx-auto px-4 text-center mb-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="mb-4 md:text-4xl lg:text-5xl font-medium">
            Découvrez Vos Ingrédients Parfaits
          </h2>
          <p className="text-lg font-light">
            Explorez les bienfaits uniques de nos ingrédients signature,
            sélectionnés pour leur efficacité prouvée.
          </p>

          {/* <Button asChild variant="outline" className="mt-6 rounded-full">
            <Link href="/ingredients" className="inline-flex items-center gap-2">
              En savoir plus
              <ChevronRight className="w-4 h-4" />
            </Link>
          </Button> */}
        </motion.div>
      </div>

      {/* ===== FULL-BLEED CAROUSEL ===== */}
      <Swiper
        modules={[Navigation]}
        navigation
        spaceBetween={0}                 // ✅ NO GAP
        slidesPerView={1.3}
        breakpoints={{
          640: { slidesPerView: 2.2 },
          1024: { slidesPerView: 3.2 },
          1440: { slidesPerView: 4.2 }, // ✅ Wider than container
        }}
        className="w-screen px-0"        // ✅ Full screen width
      >
        {ingredients.map((ingredient, index) => (
          <SwiperSlide key={ingredient.id} className="w-auto!">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.1 }}
              className="group text-center"
            >
              <Link href={ingredient.href} className="block">
                {/* IMAGE ONLY */}
                <div className="relative aspect-square w-[85vw] sm:w-[45vw] lg:w-[30vw] xl:w-[24vw] overflow-hidden">
                  <Image
                    src={ingredient.image}
                    alt={ingredient.name}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>

                {/* TEXT BELOW IMAGE */}
                <div className="px-4 py-6 flex flex-col items-center">
                  <h3 className="text-xl md:text-2xl font-medium tracking-tight mb-2">
                    {ingredient.name}
                  </h3>

                  <p className="text-base text-muted-foreground max-w-xs">
                    {ingredient.description}
                  </p>

                  <span className="inline-flex items-center gap-1 text-sm font-medium mt-4">
                    Explorer
                    <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              </Link>
            </motion.div>
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
};

export default IngredientsSection;
