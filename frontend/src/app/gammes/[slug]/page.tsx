'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { Check, ChevronRight, Layers, Loader2 } from 'lucide-react';
import { usePublicGamme } from '@/src/hooks/useGammes';
import { useCart } from '@/src/hooks/useCart';
import { Skeleton } from '@/src/components/ui/skeleton';
import { shopUrl } from '@/src/lib/shopUrl';

const fmt = (v: number | string | null) =>
  v == null ? '—' : Math.round(Number(v)).toLocaleString('fr-FR');

const GammeDetailPage = () => {
  const params = useParams();
  const slug = String(params.slug);
  const router = useRouter();
  const { gamme: g, isLoading } = usePublicGamme(slug);
  const { addToCart } = useCart();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  if (isLoading) {
    return (
      <div className="site-container px-4 py-10">
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (!g) {
    return (
      <div className="site-container px-4 py-20 text-center">
        <Layers className="mx-auto h-9 w-9 text-body" />
        <p className="mt-3 text-body">Cette gamme n’existe pas ou n’est plus disponible.</p>
        <Link href="/gammes" className="mt-3 inline-block text-sm font-semibold text-primary hover:underline">
          Voir toutes les gammes
        </Link>
      </div>
    );
  }

  const promo = g.promo_price != null && Number(g.promo_price) < Number(g.price);
  const componentsTotal = Number(g.components_total) || 0;
  const effective = Number(g.effective_price) || 0;
  const save = componentsTotal - effective;
  const factor = componentsTotal > 0 ? effective / componentsTotal : 1;
  const outOfStock = g.available_stock <= 0;

  const addGamme = async () => {
    setAdding(true);
    try {
      for (const p of g.products) {
        const base = Number(p.min_price) || 0;
        await addToCart({
          product_id: p.pkId,
          variant_id: null,
          quantity: 1,
          price: Math.max(1, Math.round(base * factor)),
          name: p.name,
          slug: p.slug,
          image: p.image ?? null,
          stock: g.available_stock,
        });
      }
      setAdded(true);
      setTimeout(() => router.push('/panier'), 700);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-[#f8f8f8] py-6">
        <div className="site-container px-4">
          <nav className="flex items-center gap-1.5 text-sm text-body">
            <Link href="/" className="hover:text-primary">Accueil</Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link href="/gammes" className="hover:text-primary">Gammes</Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="text-foreground line-clamp-1">{g.name}</span>
          </nav>
        </div>
      </div>

      <div className="site-container grid gap-8 px-4 py-8 md:grid-cols-2">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-[#f5f5f5]">
          {g.image && <Image src={g.image} alt={g.name} fill className="object-cover" unoptimized priority />}
          {promo && (
            <span className="absolute left-4 top-4 rounded-full bg-discount px-3 py-1 text-xs font-bold text-white">
              PROMO
            </span>
          )}
        </div>

        <div>
          <p className="text-sm uppercase tracking-wide text-body">
            <Link href={shopUrl(g.vendor_slug)} className="hover:text-primary">{g.vendor_name}</Link>
          </p>
          <h1 className="mt-1 text-2xl font-bold text-foreground">{g.name}</h1>

          <div className="mt-3 flex items-end gap-3">
            {promo && <span className="text-lg text-body line-through">{fmt(g.price)} F</span>}
            <span className="text-3xl font-bold text-foreground">{fmt(effective)} FCFA</span>
          </div>
          {save > 0 && (
            <p className="mt-1 text-sm font-semibold text-[#1baf7a]">
              Vous économisez {fmt(save)} FCFA vs achat séparé ({fmt(componentsTotal)} F)
            </p>
          )}

          {g.description && <p className="mt-4 text-sm leading-relaxed text-body">{g.description}</p>}

          <div className="mt-6 rounded-xl border border-[#eee] bg-white p-4">
            <p className="text-sm font-semibold text-foreground">Cette gamme contient</p>
            <ul className="mt-3 space-y-3">
              {g.products.map((p) => (
                <li key={p.pkId} className="flex items-center gap-3">
                  <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-[#f5f5f5]">
                    {p.image && <Image src={p.image} alt="" fill className="object-cover" unoptimized />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <Link href={`/produits/${p.slug}`} className="block text-sm text-foreground hover:text-primary line-clamp-1">
                      {p.name}
                    </Link>
                    <span className="text-xs text-body">{fmt(p.min_price)} FCFA</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={addGamme}
            disabled={adding || outOfStock || added}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:opacity-60 sm:w-auto"
          >
            {added ? <Check className="h-4 w-4" /> : adding ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {outOfStock ? 'Indisponible' : added ? 'Ajouté au panier' : 'Ajouter la gamme au panier'}
          </button>
          {!outOfStock && (
            <p className="mt-2 text-xs text-body">
              {g.available_stock} gamme(s) disponible(s). Les produits sont ajoutés au prix de la gamme.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default GammeDetailPage;
