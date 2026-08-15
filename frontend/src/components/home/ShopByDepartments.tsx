'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { departments, departmentProducts } from '@/src/data/homeContent';

const ShopByDepartments = () => {
  const [active, setActive] = useState(departments[0].id);

  return (
    <section className="py-10 md:py-14 bg-white">
      <div className="container mx-auto px-4">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h2 className="text-2xl md:text-3xl font-bold text-foreground">Shop by Departments</h2>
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

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-4">
          {departmentProducts.map((product) => {
            const discountPct = Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
            return (
              <Link key={product.id + product.name} href="/boutique" className="group block">
                <div className="relative aspect-square bg-[#f8f8f8] rounded-md overflow-hidden mb-2">
                  {discountPct > 0 && (
                    <span className="absolute top-2 left-2 z-10 bg-primary text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">
                      -{discountPct}%
                    </span>
                  )}
                  <Image src={product.image} alt={product.name} fill sizes="180px" className="object-cover group-hover:scale-105 transition-transform duration-500" />
                </div>
                <h3 className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors">{product.name}</h3>
                <p className="mt-1">
                  {discountPct > 0 && <span className="text-body text-xs line-through mr-1">${product.originalPrice}</span>}
                  <span className="text-discount text-sm font-bold">${product.price}</span>
                </p>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default ShopByDepartments;
