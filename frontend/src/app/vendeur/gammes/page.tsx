'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Layers, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorGammes } from '@/src/hooks/useGammes';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import { Skeleton } from '@/src/components/ui/skeleton';
import { apiClient } from '@/src/lib/apiClient';

import { vendorHref } from '@/src/lib/shopUrl';
const fmt = (v: number | string | null) =>
  v == null ? '—' : Math.round(Number(v)).toLocaleString('fr-FR');

const VendeurGammesPage = () => {
  const { vendor } = useVendor();
  const { gammes, isLoading, refresh } = useVendorGammes();
  const [deleting, setDeleting] = useState<string | null>(null);

  if (!vendor) return null;
  if (!vendor.my_permissions?.products) return <NoSectionAccess />;

  const remove = async (slug: string) => {
    if (!confirm('Supprimer cette gamme ?')) return;
    setDeleting(slug);
    try { await apiClient.delete(`/gammes/${slug}/`); await refresh(); }
    finally { setDeleting(null); }
  };

  return (
    <div className="space-y-5 font-cockpit-body">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Gammes</h1>
          <p className="mt-1 text-sm text-cockpit-on-surface-variant">Vos coffrets — plusieurs de vos produits vendus ensemble.</p>
        </div>
        <Link href={vendorHref('/vendeur/gammes/nouvelle')}
          className="inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-4 py-2 text-sm font-semibold text-white hover:bg-cockpit-primary">
          <Plus className="h-4 w-4" /> Nouvelle gamme
        </Link>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-40" />)}</div>
      ) : gammes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-cockpit-outline-variant/40 p-10 text-center">
          <Layers className="mx-auto h-8 w-8 text-cockpit-on-surface-variant" />
          <p className="mt-3 text-sm text-cockpit-on-surface-variant">Aucune gamme pour l’instant.</p>
          <Link href={vendorHref('/vendeur/gammes/nouvelle')} className="mt-3 inline-block text-sm font-semibold text-cockpit-primary-container hover:underline">
            Créer votre première gamme
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {gammes.map((g) => {
            const promo = g.promo_price != null && Number(g.promo_price) < Number(g.price);
            return (
              <div key={g.pkId} className="flex gap-4 rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-cockpit-surface-low">
                  {g.image && <Image src={g.image} alt="" fill className="object-cover" unoptimized />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-cockpit-on-surface line-clamp-1">{g.name}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${g.show_on_boutique ? 'bg-cockpit-success-container text-cockpit-success' : 'bg-cockpit-surface-container text-cockpit-on-surface-variant'}`}>
                      {g.show_on_boutique ? 'Visible' : 'Masquée'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-cockpit-on-surface-variant">{g.products.length} produit(s) · stock {g.available_stock}</p>
                  <p className="mt-1 text-sm">
                    {promo && <span className="mr-2 text-cockpit-on-surface-variant line-through">{fmt(g.price)} F</span>}
                    <span className="font-bold text-cockpit-on-surface">{fmt(g.effective_price)} FCFA</span>
                    <span className="ml-2 text-xs text-cockpit-on-surface-variant">valeur {fmt(g.components_total)} F</span>
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Link href={vendorHref(`/vendeur/gammes/${g.slug}/modifier`)}
                      className="inline-flex items-center gap-1 rounded-md border border-cockpit-outline-variant/40 px-2.5 py-1 text-xs font-medium hover:bg-cockpit-surface-low">
                      <Pencil className="h-3 w-3" /> Modifier
                    </Link>
                    <button type="button" onClick={() => remove(g.slug)} disabled={deleting === g.slug}
                      className="inline-flex items-center gap-1 rounded-md border border-cockpit-outline-variant/40 px-2.5 py-1 text-xs font-medium text-cockpit-error hover:bg-cockpit-error-container/50 disabled:opacity-50">
                      {deleting === g.slug ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />} Supprimer
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default VendeurGammesPage;
