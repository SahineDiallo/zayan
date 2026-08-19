'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import { blogPosts } from '@/src/data/homeContent';

const LatestNews = () => {
  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">Nos Derniers Articles</h2>
          <Link href="/blog" className="text-sm font-semibold text-foreground underline underline-offset-4 whitespace-nowrap">
            Voir tous les articles
          </Link>
        </div>
        <Swiper
          modules={[Navigation]}
          navigation
          spaceBetween={20}
          slidesPerView={1}
          breakpoints={{
            640: { slidesPerView: 2 },
            1024: { slidesPerView: 3 },
          }}
        >
          {blogPosts.map((post) => (
            <SwiperSlide key={post.id}>
              <article>
                <Link href="/blog" className="block relative aspect-[4/3] rounded-md overflow-hidden mb-3 group">
                  <Image src={post.image} alt={post.title} fill sizes="(max-width: 768px) 50vw, 25vw" className="object-cover group-hover:scale-105 transition-transform duration-500" />
                </Link>
                <p className="text-xs text-body mb-1.5">{post.date} • par {post.author}</p>
                <h3 className="text-sm font-semibold text-foreground mb-2 line-clamp-2">{post.title}</h3>
                <Link href="/blog" className="text-xs font-semibold text-primary underline">Lire la suite</Link>
              </article>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
};

export default LatestNews;
