'use client';

import Image from 'next/image';
import Link from 'next/link';

const cards = [
  {
    id: 1,
    title: 'Un Regard Qui Parle, Eyeliner Parfait',
    subtitle: 'Nourrissez votre peau, et célébrez',
    image: '/template06/promo/cms-banner03.jpg',
  },
  {
    id: 2,
    title: 'Colorez Votre Monde Avec Élégance',
    subtitle: 'Chaque geste, chaque instant',
    image: '/template06/promo/cms-banner04.jpg',
  },
];

const PromoBannerStrip = () => {
  return (
    <section className="py-6">
      <div className="container mx-auto px-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {cards.map((card) => (
          <Link
            key={card.id}
            href="/boutique"
            className="relative h-[220px] md:h-[280px] rounded-lg overflow-hidden flex items-start p-6 group"
          >
            <Image
              src={card.image}
              alt={card.title}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="relative z-10 max-w-[55%]">
              <p className="text-xs text-foreground/70 mb-1">{card.subtitle}</p>
              <h3 className="text-xl md:text-2xl font-bold text-foreground mb-3">{card.title}</h3>
              <span className="text-xs font-semibold underline text-foreground">Acheter maintenant</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default PromoBannerStrip;
