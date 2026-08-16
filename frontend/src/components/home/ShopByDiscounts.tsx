import Image from 'next/image';
import Link from 'next/link';
import { Star } from 'lucide-react';
import { discountProducts } from '@/src/data/homeContent';
import CountdownTimer from './CountdownTimer';

const ShopByDiscounts = () => {
  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">Shop by Discounts!</h2>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-6">
          <Link href="/boutique" className="relative rounded-lg overflow-hidden min-h-[280px] flex items-end p-6 bg-[#f9dfe4]">
            <Image src="/template/hero/cms-banner05.jpg" alt="Beauty Bonanza Sale" fill className="object-cover" />
            <div className="relative z-10">
              <h3 className="text-2xl font-bold text-foreground mb-1">Beauty Bonanza Sale</h3>
              <p className="text-sm text-foreground/70">Starting From</p>
              <p className="text-2xl font-bold text-foreground mb-2">$399</p>
              <span className="text-sm font-semibold underline text-foreground">Shop Now</span>
            </div>
          </Link>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {discountProducts.map((product) => {
              const discountPct = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
              return (
                <Link
                  key={product.id + product.name}
                  href="/boutique"
                  className="group flex gap-3 border border-[#eee] rounded-md p-3 hover:shadow-md transition-shadow"
                >
                  <div className="relative w-20 h-20 shrink-0 bg-[#f8f8f8] rounded overflow-hidden">
                    <Image src={product.image} alt={product.name} fill sizes="80px" className="object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-medium text-foreground line-clamp-1">{product.name}</h3>
                    <div className="flex items-center gap-0.5 my-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`w-3 h-3 ${i < product.rating ? 'fill-star text-star' : 'text-[#e0e0e0]'}`} />
                      ))}
                    </div>
                    <p className="mb-2">
                      {discountPct > 0 && <span className="text-body text-xs line-through mr-1.5">${product.originalPrice}</span>}
                      <span className="text-discount text-sm font-bold">${product.price}</span>
                    </p>
                    <CountdownTimer targetDate={product.targetDate} />
                    <span className="mt-2 inline-block bg-primary group-hover:bg-primary-dark transition-colors text-white text-xs font-semibold px-4 py-2 rounded-md">
                      Add To Cart
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default ShopByDiscounts;
