'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight, Layers } from 'lucide-react';
import { usePublicGammes } from '@/src/hooks/useGammes';
import { Skeleton } from '@/src/components/ui/skeleton';

const fmt = (v: number | string | null) =>
  v == null ? '—' : Math.round(Number(v)).toLocaleString('fr-FR');

const GammesView = () => {
  const { gammes, isLoading } = usePublicGammes();

  return (
    <div className="min-h-screen bg-background">
      <div className="relative h-[160px] md:h-[220px] flex items-center overflow-hidden bg-[#f8f8f8]">
        <Image src="/hero/page-banner.jpg" alt="" fill priority className="object-cover" />
        <div className="absolute inset-0 bg-black/35" />
        <div className="relative z-10 site-container px-4">
          <nav className="mb-2 flex items-center gap-1.5 text-sm text-white/85">
            <Link href="/" className="hover:text-white transition-colors">Accueil</Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="text-white">Gammes</span>
          </nav>
          <h1 className="text-[26px] font-bold text-white">Nos gammes</h1>
          <p className="mt-1 text-sm text-white/85">Des coffrets pensés par nos boutiques — plusieurs produits, un prix.</p>
        </div>
      </div>

      <div className="site-container px-4 py-8">
        {isLoading ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72" />)}
          </div>
        ) : gammes.length === 0 ? (
          <div className="py-20 text-center">
            <Layers className="mx-auto h-9 w-9 text-body" />
            <p className="mt-3 text-body">Aucune gamme disponible pour le moment.</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {gammes.map((g) => {
              const promo = g.promo_price != null && Number(g.promo_price) < Number(g.price);
              const save = Number(g.components_total) - Number(g.effective_price);
              return (
                <Link key={g.pkId} href={`/gammes/${g.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#eee] bg-white transition-shadow hover:shadow-md">
                  <div className="relative aspect-[4/3] bg-[#f5f5f5]">
                    {g.image && <Image src={g.image} alt={g.name} fill className="object-cover" unoptimized />}
                    {promo && (
                      <span className="absolute left-3 top-3 rounded-full bg-discount px-2 py-0.5 text-xs font-bold text-white">
                        PROMO
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-xs uppercase tracking-wide text-body">{g.vendor_name}</p>
                    <h3 className="mt-0.5 font-semibold text-foreground line-clamp-1 group-hover:text-primary">{g.name}</h3>
                    <p className="mt-1 text-xs text-body">{g.products.length} produits</p>
                    <div className="mt-auto pt-3">
                      {promo && <span className="mr-2 text-sm text-body line-through">{fmt(g.price)} F</span>}
                      <span className="text-lg font-bold text-foreground">{fmt(g.effective_price)} FCFA</span>
                      {save > 0 && <span className="ml-2 text-xs font-semibold text-[#1baf7a]">−{fmt(save)} F</span>}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default GammesView;
