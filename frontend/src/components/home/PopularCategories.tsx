import Image from 'next/image';
import Link from 'next/link';
import { popularCategories } from '@/src/data/homeContent';

const PopularCategories = () => {
  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Popular Categories</h2>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-6">
          {popularCategories.map((cat) => (
            <Link key={cat.id} href="/boutique" className="flex flex-col items-center text-center group">
              <div className="relative w-24 h-24 md:w-32 md:h-32 rounded-full overflow-hidden mb-3">
                <Image src={cat.image} alt={cat.name} fill sizes="128px" className="object-cover group-hover:scale-105 transition-transform duration-500" />
              </div>
              <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{cat.name}</h3>
              <p className="text-xs text-body">{cat.count} Products</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

export default PopularCategories;
