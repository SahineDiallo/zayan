'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import { useVendorProducts } from '@/src/hooks/useVendorProducts';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import type { Product } from '@/src/lib/api';

const formatPrice = (product: Product) => {
  const prices = product.variants.map((v) => Number(v.promo_price ?? v.price)).filter((p) => !Number.isNaN(p));
  if (prices.length === 0) return '—';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return `${min.toLocaleString('fr-FR')} FCFA`;
  return `${min.toLocaleString('fr-FR')} – ${max.toLocaleString('fr-FR')} FCFA`;
};

const totalStock = (product: Product) => product.variants.reduce((sum, v) => sum + v.stock, 0);

const ProduitsPage = () => {
  const { products, isLoading, refresh } = useVendorProducts();
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async (product: Product) => {
    if (!confirm(`Supprimer « ${product.name} » ? Cette action est irréversible.`)) return;
    setError(null);
    setDeletingSlug(product.slug);
    try {
      await apiClient.delete(`/products/${product.slug}/`);
      await refresh();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de supprimer ce produit.'));
    } finally {
      setDeletingSlug(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-lg font-bold text-foreground">Produits</h2>
        <Link
          href="/vendeur/produits/nouveau"
          className="inline-flex items-center gap-2 bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-4 py-2.5 rounded-[5px]"
        >
          <Plus className="w-4 h-4" />
          Nouveau produit
        </Link>
      </div>

      {error && (
        <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      {isLoading ? (
        <p className="text-body text-sm py-10 text-center">Chargement...</p>
      ) : products.length === 0 ? (
        <div className="border border-dashed border-[#e0e0e0] rounded-[5px] py-16 text-center">
          <Package className="w-10 h-10 text-body mx-auto mb-3" />
          <p className="text-body mb-4">Vous n&apos;avez pas encore ajouté de produit.</p>
          <Link
            href="/vendeur/produits/nouveau"
            className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-6 py-2.5 rounded-[5px]"
          >
            Ajouter mon premier produit
          </Link>
        </div>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0]">
          {products.map((product) => (
            <div key={product.pkId} className="flex items-center gap-4 p-3">
              <div className="relative w-14 h-14 shrink-0 rounded-[5px] overflow-hidden bg-[#f8f8f8]">
                {product.image && <Image src={product.image} alt={product.name} fill sizes="56px" className="object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{product.name}</p>
                <p className="text-xs text-body">
                  {formatPrice(product)} · {totalStock(product)} en stock
                </p>
              </div>
              <span
                className={`text-xs font-semibold px-2 py-1 rounded shrink-0 ${
                  product.is_active ? 'bg-[#e6f7e6] text-[#2a7a25]' : 'bg-[#f0f0f0] text-body'
                }`}
              >
                {product.is_active ? 'Actif' : 'Brouillon'}
              </span>
              <Link
                href={`/vendeur/produits/${product.slug}/modifier`}
                className="shrink-0 text-sm font-semibold text-primary hover:underline"
              >
                Modifier
              </Link>
              <button
                type="button"
                onClick={() => handleDelete(product)}
                disabled={deletingSlug === product.slug}
                aria-label="Supprimer"
                className="shrink-0 text-body hover:text-discount transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ProduitsPage;
