'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/src/components/ui/sheet';
import { useProducts } from '@/src/hooks/useFilteredProducts';
import { Skeleton } from '@/src/components/ui/skeleton';

interface TopOffersDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TopOffersDrawer = ({ open, onOpenChange }: TopOffersDrawerProps) => {
  const { products, isLoading } = useProducts('', {
    search: '',
    page: 1,
    categories: [],
    subcategories: [],
    minPrice: 0,
    maxPrice: 0,
    sortBy: 'featured',
    promo: true,
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="bg-white w-full sm:max-w-sm flex flex-col p-0">
        <SheetHeader className="p-5 border-b border-[#eee] text-left">
          <SheetTitle>Top Offers!</SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <ul className="space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <li key={i} className="flex items-center gap-3">
                  <Skeleton className="w-16 h-16 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3.5 w-16" />
                  </div>
                </li>
              ))}
            </ul>
          ) : products.length === 0 ? (
            <p className="text-sm text-body py-8 text-center">Aucune offre en ce moment.</p>
          ) : (
            <ul className="space-y-4">
              {products.slice(0, 10).map((product) => {
                const variant = product.variants?.[0];
                const hasPromo = variant?.promo_price != null;
                return (
                  <li key={product.pkId}>
                    <Link
                      href={`/produits/${product.slug}`}
                      onClick={() => onOpenChange(false)}
                      className="flex items-center gap-3 group"
                    >
                      <span className="relative w-16 h-16 shrink-0 rounded-md overflow-hidden bg-[#f8f8f8]">
                        {product.image && <Image src={product.image} alt={product.name} fill sizes="64px" className="object-cover" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-foreground group-hover:text-primary transition-colors line-clamp-2">
                          {product.name}
                        </span>
                        <span className="mt-1 block">
                          {hasPromo ? (
                            <>
                              <span className="text-body text-xs line-through mr-1.5">
                                {Number(variant.price).toLocaleString('fr-FR')} FCFA
                              </span>
                              <span className="text-sm font-semibold text-discount">
                                {Number(variant.promo_price).toLocaleString('fr-FR')} FCFA
                              </span>
                            </>
                          ) : (
                            <span className="text-sm font-semibold text-foreground">
                              {Number(product.min_price).toLocaleString('fr-FR')} FCFA
                            </span>
                          )}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="p-5 border-t border-[#eee]">
          <Link
            href="/boutique?promo=1"
            onClick={() => onOpenChange(false)}
            className="block w-full text-center bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold py-2.5 rounded-[5px]"
          >
            Voir toutes les offres
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default TopOffersDrawer;
