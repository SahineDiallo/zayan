import { Star } from 'lucide-react';
import { testimonials } from '@/src/data/homeContent';

const Testimonials = () => {
  return (
    <section className="py-10 md:py-14 bg-[#f8f8f8]">
      <div className="container mx-auto px-4">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-6">What Our Customers Says!</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {testimonials.map((t) => (
            <div key={t.id} className="bg-white rounded-lg p-5">
              <p className="text-sm text-body mb-4">{t.text}</p>
              <p className="text-sm font-semibold text-foreground">{t.name}</p>
              <div className="flex items-center gap-0.5 mt-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className={`w-3.5 h-3.5 ${i < t.rating ? 'fill-star text-star' : 'text-[#e0e0e0]'}`} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Testimonials;
