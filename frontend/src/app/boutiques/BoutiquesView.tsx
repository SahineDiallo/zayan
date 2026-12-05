'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight, Store } from 'lucide-react';
import { useVendorList } from '@/src/hooks/useVendorList';
import { VendorLogo, VendorBanner } from '@/src/components/shop/VendorMedia';
import { Skeleton } from '@/src/components/ui/skeleton';
import { shopUrl } from '@/src/lib/shopUrl';

const VendorCardSkeleton = () => (
  <div className="border border-[#e0e0e0] rounded-[5px] overflow-hidden">
    <Skeleton className="w-full h-28 rounded-none" />
    <div className="p-4">
      <Skeleton className="w-10 h-10 rounded-full -mt-9 mb-3 border-2 border-white" />
      <Skeleton className="h-4 w-2/3 mb-2" />
      <Skeleton className="h-3 w-full" />
    </div>
  </div>
);

const BoutiquesView = () => {
  const { vendors, isLoading } = useVendorList();

  return (
    <div className="min-h-screen bg-background">
      <div className="relative h-[160px] md:h-[220px] flex items-center overflow-hidden bg-[#f8f8f8]">
        <Image src="/hero/page-banner.jpg" alt="" fill priority className="object-cover" />
        <div className="absolute inset-0 bg-black/35" />
        <div className="relative z-10 site-container px-4">
          <nav className="flex items-center gap-1.5 text-sm text-white/85 mb-2">
            <Link href="/" className="hover:text-white transition-colors">Accueil</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-white">Nos boutiques</span>
          </nav>
          <h1 className="text-3xl md:text-4xl font-bold text-white">Nos boutiques</h1>
        </div>
      </div>

      <div className="site-container px-4 py-8 md:py-10">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <VendorCardSkeleton key={i} />
            ))}
          </div>
        ) : vendors.length === 0 ? (
          <div className="text-center py-20">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[#f8f8f8] mb-4">
              <Store className="w-8 h-8 text-body" />
            </div>
            <p className="text-lg font-medium text-foreground mb-2">Aucune boutique pour le moment</p>
            <p className="text-sm text-body">Revenez bientôt pour découvrir nos vendeurs</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {vendors.map((vendor) => (
              <Link
                key={vendor.id}
                href={shopUrl(vendor.slug)}
                className="group block border border-[#e0e0e0] rounded-[5px] overflow-hidden hover:border-primary/60 transition-colors"
              >
                <VendorBanner src={vendor.banner} name={vendor.name} className="w-full h-28" />
                <div className="p-4">
                  <VendorLogo
                    src={vendor.logo}
                    name={vendor.name}
                    className="w-12 h-12 -mt-10 mb-3 border-2 border-white shadow shrink-0"
                  />
                  <h3 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors mb-1">
                    {vendor.name}
                  </h3>
                  {vendor.description && (
                    <p className="text-xs text-body line-clamp-2">{vendor.description}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default BoutiquesView;
