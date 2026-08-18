'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Eye, Heart, Star } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import { departments, departmentProducts } from '@/src/data/homeContent';

const ShopByDepartments = () => {
  const [active, setActive] = useState(departments[0].id);
  const [wishlisted, setWishlisted] = useState<Set<string>>(new Set());

  const toggleWishlist = (e: React.MouseEvent, key: string) => {
    e.preventDefault();
    e.stopPropagation();
    setWishlisted((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">Achetez par Catégorie</h2>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
            {departments.map((dept) => (
              <button
                key={dept.id}
                onClick={() => setActive(dept.id)}
                className={`transition-colors ${active === dept.id ? 'text-primary' : 'text-body hover:text-foreground'}`}
              >
                {dept.name}
              </button>
            ))}
          </div>
        </div>

        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={16}
          slidesPerView={2}
          breakpoints={{
            480: { slidesPerView: 3, spaceBetween: 20 },
            768: { slidesPerView: 4 },
            1024: { slidesPerView: 7 },
          }}
        >
          {departmentProducts.map((product) => {
            const key = product.id + product.name;
            const discountPct = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
            const isWishlisted = wishlisted.has(key);
            return (
              <SwiperSlide key={key}>
                <Link href="/boutique" className="group block border border-[#e0e0e0] rounded-[5px] overflow-hidden hover:shadow-md transition-shadow">
                  <div className="relative aspect-square bg-[#f8f8f8] overflow-hidden mb-2">
                    {discountPct > 0 && (
                      <span className="absolute top-2 left-2 z-10 bg-primary text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">
                        -{discountPct}%
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => toggleWishlist(e, key)}
                      aria-label="Ajouter aux favoris"
                      aria-pressed={isWishlisted}
                      className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center hover:scale-105 transition-transform"
                    >
                      <Heart className={`w-3 h-3 ${isWishlisted ? 'fill-discount text-discount' : 'text-foreground'}`} />
                    </button>
                    <span className="absolute top-9 right-2 z-10 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center" aria-hidden="true">
                      <Eye className="w-3 h-3 text-foreground" />
                    </span>
                    <Image src={product.image} alt={product.name} fill sizes="180px" className="object-cover group-hover:scale-105 transition-transform duration-500" />
                  </div>
                  <div className="px-3 pb-3">
                    <h3 className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors">{product.name}</h3>
                    <div className="flex items-center gap-0.5 mt-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`w-3 h-3 ${i < product.rating ? 'fill-star text-star' : 'text-[#e0e0e0]'}`} />
                      ))}
                    </div>
                    <p className="mt-1 mb-2">
                      {discountPct > 0 && <span className="text-body text-xs line-through mr-1">{product.originalPrice.toLocaleString('fr-FR')} FCFA</span>}
                      <span className="text-discount text-sm font-bold">{product.price.toLocaleString('fr-FR')} FCFA</span>
                    </p>
                    <span className="block w-full text-center bg-primary group-hover:bg-primary-dark transition-colors text-white text-xs font-semibold py-2 rounded-md">
                      Ajouter au panier
                    </span>
                  </div>
                </Link>
              </SwiperSlide>
            );
          })}
        </Swiper>
      </div>
    </section>
  );
};

export default ShopByDepartments;
