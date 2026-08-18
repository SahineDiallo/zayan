'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import { discountProducts } from '@/src/data/homeContent';
import CountdownTimer from './CountdownTimer';

const productPairs = discountProducts.reduce<(typeof discountProducts)[]>((pairs, product, i) => {
  if (i % 2 === 0) pairs.push([product]);
  else pairs[pairs.length - 1].push(product);
  return pairs;
}, []);

const promoTiles = [
  { id: 1, title: 'Grande Vente Beauté', subtitle: null, price: '39 900 FCFA', priceLabel: 'À partir de', discount: null, image: '/template/hero/cms-banner05.jpg' },
  { id: 2, title: 'Offre Beauté Limitée', subtitle: 'Meilleures offres !', price: null, priceLabel: null, discount: '15%', image: '/template/hero/cms-banner06.jpg' },
  { id: 3, title: 'Bonnes Affaires Beauté', subtitle: 'Promo du week-end !', price: null, priceLabel: null, discount: '10%', image: '/template/hero/cms-banner07.jpg' },
  { id: 4, title: 'Glamour à Prix Réduit', subtitle: 'Nouvelles offres !', price: null, priceLabel: null, discount: '12%', image: '/template/hero/cms-banner08.jpg' },
];

const ShopByDiscounts = () => {
  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Nos Bonnes Affaires !</h2>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-6">
          <Link href="/boutique" className="relative rounded-lg overflow-hidden min-h-[280px] flex items-end p-6 bg-[#f9dfe4]">
            <Image src="/template/hero/cms-banner05.jpg" alt="Grande Vente Beauté" fill className="object-cover" />
            <div className="relative z-10">
              <h3 className="text-2xl font-bold text-foreground mb-1">Grande Vente Beauté</h3>
              <p className="text-sm text-foreground/70">À partir de</p>
              <p className="text-2xl font-bold text-foreground mb-2">39 900 FCFA</p>
              <span className="text-sm font-semibold underline text-foreground">Acheter maintenant</span>
            </div>
          </Link>

          <Swiper
            modules={[Navigation]}
            navigation
            slidesPerView={1}
            spaceBetween={16}
            breakpoints={{
              640: { slidesPerView: 2 },
            }}
            className="w-full"
          >
            {productPairs.map((pair, i) => (
              <SwiperSlide key={i}>
                <div className="grid grid-rows-2 gap-4 h-full">
                  {pair.map((product) => {
                    const discountPct = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
                    return (
                      <Link key={product.id + product.name} href="/boutique" className="group flex gap-3">
                        <div className="relative w-[43%] aspect-square shrink-0 bg-[#f8f8f8] border border-[#e0e0e0] rounded-[5px] overflow-hidden">
                          <Image src={product.image} alt={product.name} fill sizes="43vw" className="object-cover" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="text-sm font-medium text-foreground line-clamp-1">{product.name}</h3>
                          <div className="flex items-center gap-0.5 my-1">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star key={idx} className={`w-3 h-3 ${idx < product.rating ? 'fill-star text-star' : 'text-[#e0e0e0]'}`} />
                            ))}
                          </div>
                          <p className="mb-2">
                            {discountPct > 0 && <span className="text-body text-xs line-through mr-1.5">{product.originalPrice.toLocaleString('fr-FR')} FCFA</span>}
                            <span className="text-discount text-sm font-bold">{product.price.toLocaleString('fr-FR')} FCFA</span>
                          </p>
                          <CountdownTimer targetDate={product.targetDate} />
                          <span className="mt-2 inline-block bg-primary group-hover:bg-primary-dark transition-colors text-white text-xs font-semibold px-4 py-2 rounded-md">
                            Ajouter au panier
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
        </div>

        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={16}
          slidesPerView={2}
          className="mt-8"
          breakpoints={{
            640: { slidesPerView: 3, spaceBetween: 20 },
            1024: { slidesPerView: 4 },
          }}
        >
          {promoTiles.map((tile) => (
            <SwiperSlide key={tile.id}>
              <Link href="/boutique" className="relative block rounded-lg overflow-hidden h-[180px] p-4 group">
                <Image src={tile.image} alt={tile.title} fill sizes="240px" className="object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="relative z-10">
                  <h3 className="text-base font-bold text-foreground">{tile.title}</h3>
                  {tile.subtitle && <p className="text-xs text-foreground/70 mb-1">{tile.subtitle}</p>}
                  {tile.priceLabel && <p className="text-xs text-foreground/70">{tile.priceLabel}</p>}
                  <p className="text-xl font-bold text-foreground mb-1">{tile.price ?? tile.discount}</p>
                  <span className="text-xs font-semibold underline text-foreground">Acheter maintenant</span>
                </div>
              </Link>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
};

export default ShopByDiscounts;
