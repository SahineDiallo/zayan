'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useVendorProducts } from '@/src/hooks/useVendorProducts';
import { hasRealImage } from '@/src/lib/utils';
import { labelClass } from '@/src/lib/formStyles';
import { Skeleton } from '@/src/components/ui/skeleton';

interface FeaturedProductsPickerProps {
  value: string[];
  onChange: (ids: string[]) => void;
  vendorSlug: string;
  max?: number;
}

const fmtPrice = (v: number | string) =>
  parseFloat(String(v)).toLocaleString('fr-FR');

const FeaturedProductsPicker = ({ value, onChange, vendorSlug, max = 6 }: FeaturedProductsPickerProps) => {
  const [open, setOpen] = useState(false);
  const { products, isLoading } = useVendorProducts();
  // /products/mine/ scopes to every vendor a staff member belongs to, not
  // just this one — filter to this vendor's own products only, otherwise a
  // multi-shop staffer could feature another vendor's product here.
  const ownProducts = products.filter((p) => p.vendor?.slug === vendorSlug);
  const selectedProducts = ownProducts.filter((p) => value.includes(p.pkId));

  const toggle = (pkId: string) => {
    if (value.includes(pkId)) {
      onChange(value.filter((id) => id !== pkId));
    } else if (value.length < max) {
      onChange([...value, pkId]);
    }
  };

  return (
    <div>
      <label className={labelClass}>
        Produits mis en avant <span className="text-body font-normal">({value.length}/{max})</span>
      </label>

      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full min-h-9 px-3.5 py-2 text-sm border border-[#e0e0e0] rounded-[3px] text-left hover:border-primary transition-colors"
        >
          {selectedProducts.length === 0 ? (
            <span className="text-body">Choisir des produits...</span>
          ) : (
            <span className="flex flex-wrap gap-1.5">
              {selectedProducts.map((p) => (
                <span key={p.pkId} className="inline-block bg-[#f8f8f8] rounded-full px-2.5 py-1 text-xs text-foreground">
                  {p.name}
                </span>
              ))}
            </span>
          )}
        </button>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] p-3">
          {isLoading ? (
            <div className="divide-y divide-[#f0f0f0]">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <Skeleton className="w-4 h-4 shrink-0" />
                  <Skeleton className="w-9 h-9 shrink-0 rounded-[3px]" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
              ))}
            </div>
          ) : ownProducts.length === 0 ? (
            <p className="text-sm text-body py-3 text-center">Aucun produit disponible.</p>
          ) : (
            <ul className="max-h-64 overflow-y-auto divide-y divide-[#f0f0f0]">
              {ownProducts.map((p) => {
                const checked = value.includes(p.pkId);
                const disabled = !checked && value.length >= max;
                return (
                  <li key={p.pkId}>
                    <label className={`flex items-center gap-3 py-2 cursor-pointer ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={() => toggle(p.pkId)}
                        className="w-4 h-4 shrink-0 accent-black"
                      />
                      <span className="relative w-9 h-9 rounded-[3px] overflow-hidden shrink-0 bg-[#f8f8f8]">
                        {hasRealImage(p.image) && (
                          <Image src={p.image} alt={p.name} fill sizes="36px" className="object-cover" />
                        )}
                      </span>
                      <span className="flex-1 min-w-0 text-sm text-foreground truncate">{p.name}</span>
                      <span className="text-xs text-body shrink-0">{fmtPrice(p.min_price)} FCFA</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-2 text-xs font-semibold text-body hover:text-foreground"
          >
            Fermer
          </button>
        </div>
      )}
    </div>
  );
};

export default FeaturedProductsPicker;
