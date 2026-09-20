'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useMemo, useRef, useState } from 'react';
import debounce from 'lodash/debounce';
import { ChevronLeft, ChevronRight, Package, Plus, Search, Trash2 } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorProducts, useVendorProductCategories } from '@/src/hooks/useVendorProducts';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { hasRealImage } from '@/src/lib/utils';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import { getPageNumbers } from '@/src/lib/pagination';
import Select from '@/src/components/ui/select';
import DateField from '@/src/components/ui/dateField';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/src/components/ui/pagination';
import { SkeletonTableRows } from '@/src/components/ui/skeleton';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import type { Product } from '@/src/lib/api';

type StatusFilter = 'all' | 'active' | 'draft' | 'archived';

const formatPrice = (product: Product) => {
  const prices = product.variants.map((v) => Number(v.promo_price ?? v.price)).filter((p) => !Number.isNaN(p));
  if (prices.length === 0) return '—';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return `${min.toLocaleString('fr-FR')} FCFA`;
  return `${min.toLocaleString('fr-FR')} – ${max.toLocaleString('fr-FR')} FCFA`;
};

const totalStock = (product: Product) => product.variants.reduce((sum, v) => sum + v.stock, 0);

const LOW_STOCK_THRESHOLD = 5;

const StockBadge = ({ stock }: { stock: number }) => {
  if (stock === 0) {
    return <span className="text-xs font-semibold px-2 py-1 rounded shrink-0 bg-discount/10 text-discount">Épuisé</span>;
  }
  if (stock < LOW_STOCK_THRESHOLD) {
    return <span className="text-xs font-semibold px-2 py-1 rounded shrink-0 bg-[#fdf2e0] text-[#b8720a]">Stock faible ({stock})</span>;
  }
  return <span className="text-body">{stock}</span>;
};

const ProduitsPage = () => {
  const { vendor } = useVendor();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [archivingSlug, setArchivingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isActive = status === 'all' || status === 'archived' ? undefined : status === 'active';
  const isArchived = status === 'archived' ? true : status === 'all' ? undefined : false;
  const { products, totalPages, isLoading, refresh } = useVendorProducts({
    page, search, ordering, isActive, isArchived, startDate, endDate, category,
  });
  const { categories } = useVendorProductCategories();
  const hasFiltersApplied =
    search !== '' || status !== 'all' || startDate !== '' || endDate !== '' || category !== '';

  const debouncedSetSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearch(value);
        setPage(1);
        setSelectedIds(new Set());
      }, 300),
    []
  );

  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearchInput(e.target.value);
      debouncedSetSearch(e.target.value);
    },
    [debouncedSetSearch]
  );

  const handleStatusChange = (value: StatusFilter) => {
    setStatus(value);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleCategoryChange = (value: string) => {
    setCategory(value);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handleOrderingChange = (value: string) => {
    setOrdering(value);
    setPage(1);
    setSelectedIds(new Set());
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    setSelectedIds(new Set());
  };

  const allOnPageSelected = products.length > 0 && products.every((p) => selectedIds.has(p.pkId));
  const someOnPageSelected = products.some((p) => selectedIds.has(p.pkId));
  const selectAllRef = useRef<HTMLInputElement>(null);
  if (selectAllRef.current) {
    selectAllRef.current.indeterminate = someOnPageSelected && !allOnPageSelected;
  }

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(products.map((p) => p.pkId)));
    }
  };

  const toggleOne = (pkId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(pkId)) next.delete(pkId);
      else next.add(pkId);
      return next;
    });
  };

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

  const handleToggleArchive = async (product: Product) => {
    setError(null);
    setArchivingSlug(product.slug);
    try {
      await apiClient.patch(`/products/${product.slug}/`, { is_archived: !product.is_archived });
      await refresh();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'archiver ce produit."));
    } finally {
      setArchivingSlug(null);
    }
  };

  const handleBulkAction = async (action: 'activate' | 'deactivate' | 'archive' | 'unarchive' | 'delete') => {
    if (action === 'delete') {
      const confirmed = confirm(
        `Supprimer définitivement ${selectedIds.size} produit(s) ? Cette action est irréversible. ` +
        `Un produit déjà commandé ne peut pas être supprimé (son historique de ventes doit être conservé) — archivez-le plutôt.`
      );
      if (!confirmed) return;
    }
    setError(null);
    setBulkLoading(true);
    try {
      const result = await apiClient.post<{ affected: number; skipped?: string[] }>(
        '/products/bulk/', { action, product_ids: [...selectedIds] },
      );
      if (result.skipped && result.skipped.length > 0) {
        setError(
          `${result.affected} produit(s) supprimé(s). Non supprimés — déjà commandés, archivez-les plutôt : ${result.skipped.join(', ')}.`
        );
      }
      setSelectedIds(new Set());
      await refresh();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'effectuer cette action groupée."));
    } finally {
      setBulkLoading(false);
    }
  };

  const pageNumbers = getPageNumbers(page, totalPages);

  if (!vendor?.my_permissions?.products) return <NoSectionAccess />;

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

      {selectedIds.size > 0 ? (
        <div className="flex items-center gap-3 mb-4 border border-[#e0e0e0] rounded-[5px] px-4 py-3 bg-[#f8f8f8]">
          <p className="text-sm font-medium text-foreground">{selectedIds.size} sélectionné(s)</p>
          <div className="flex items-center gap-4 ml-auto">
            <button
              type="button"
              onClick={() => handleBulkAction('activate')}
              disabled={bulkLoading}
              className="text-sm font-semibold text-primary hover:underline disabled:opacity-50"
            >
              Activer
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('deactivate')}
              disabled={bulkLoading}
              className="text-sm font-semibold text-body hover:text-foreground transition-colors disabled:opacity-50"
            >
              Désactiver
            </button>
            {status === 'archived' ? (
              <button
                type="button"
                onClick={() => handleBulkAction('unarchive')}
                disabled={bulkLoading}
                className="text-sm font-semibold text-primary hover:underline disabled:opacity-50"
              >
                Désarchiver
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleBulkAction('archive')}
                disabled={bulkLoading}
                className="text-sm font-semibold text-body hover:text-foreground transition-colors disabled:opacity-50"
              >
                Archiver
              </button>
            )}
            <button
              type="button"
              onClick={() => handleBulkAction('delete')}
              disabled={bulkLoading}
              className="text-sm font-semibold text-discount hover:underline disabled:opacity-50"
            >
              Supprimer
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-sm text-body hover:text-foreground transition-colors"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-body" />
            <input
              type="text"
              value={searchInput}
              onChange={handleSearchChange}
              placeholder="Rechercher un produit..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <Select
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as StatusFilter)}
            wrapperClassName="w-full sm:w-44 shrink-0"
          >
            <option value="all">Tous les statuts</option>
            <option value="active">Actifs</option>
            <option value="draft">Brouillons</option>
            <option value="archived">Archivés</option>
          </Select>
          <Select
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value)}
            wrapperClassName="w-full sm:w-48 shrink-0"
          >
            <option value="">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.pkId} value={c.slug}>{c.name}</option>
            ))}
          </Select>
          <Select
            value={ordering}
            onChange={(e) => handleOrderingChange(e.target.value)}
            wrapperClassName="w-full sm:w-48 shrink-0"
          >
            <option value="-created_at">Plus récent</option>
            <option value="created_at">Plus ancien</option>
            <option value="name">Nom (A → Z)</option>
            <option value="-name">Nom (Z → A)</option>
          </Select>
        </div>
      )}

      {selectedIds.size === 0 && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
          <div className="flex items-center gap-2">
            <label className={`${labelClass} mb-0 shrink-0`}>Du</label>
            <DateField
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
              wrapperClassName="w-auto"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className={`${labelClass} mb-0 shrink-0`}>Au</label>
            <DateField
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
              wrapperClassName="w-auto"
            />
          </div>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => { setStartDate(''); setEndDate(''); setPage(1); }}
              className="text-sm text-body hover:text-foreground transition-colors"
            >
              Effacer les dates
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="border border-[#e0e0e0] rounded-[5px] overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="border-b border-[#f0f0f0] text-left text-xs font-semibold text-body uppercase tracking-wide">
                <th className="w-10 px-3 py-3" />
                <th className="px-3 py-3">Produit</th>
                <th className="px-3 py-3">Catégorie</th>
                <th className="px-3 py-3">Prix</th>
                <th className="px-3 py-3">Stock</th>
                <th className="px-3 py-3">Statut</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              <SkeletonTableRows rows={6} columns={7} />
            </tbody>
          </table>
        </div>
      ) : products.length === 0 ? (
        <div className="border border-dashed border-[#e0e0e0] rounded-[5px] py-16 text-center">
          <Package className="w-10 h-10 text-body mx-auto mb-3" />
          {hasFiltersApplied ? (
            <>
              <p className="text-body mb-4">Aucun produit ne correspond à cette recherche.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearch('');
                  setStatus('all');
                  setCategory('');
                  setStartDate('');
                  setEndDate('');
                  setPage(1);
                }}
                className="text-sm font-semibold text-primary hover:underline"
              >
                Réinitialiser les filtres
              </button>
            </>
          ) : (
            <>
              <p className="text-body mb-4">Vous n&apos;avez pas encore ajouté de produit.</p>
              <Link
                href="/vendeur/produits/nouveau"
                className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-6 py-2.5 rounded-[5px]"
              >
                Ajouter mon premier produit
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="border-b border-[#f0f0f0] text-left text-xs font-semibold text-body uppercase tracking-wide">
                <th className="w-10 px-3 py-3">
                  <input ref={selectAllRef} type="checkbox" checked={allOnPageSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-black" />
                </th>
                <th className="px-3 py-3">Produit</th>
                <th className="px-3 py-3">Catégorie</th>
                <th className="px-3 py-3">Prix</th>
                <th className="px-3 py-3">Stock</th>
                <th className="px-3 py-3">Statut</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              {products.map((product) => (
                <tr key={product.pkId} className="hover:bg-[#f8f8f8] transition-colors">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(product.pkId)}
                      onChange={() => toggleOne(product.pkId)}
                      className="w-4 h-4 accent-black"
                    />
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-11 h-11 shrink-0 rounded-[5px] overflow-hidden bg-[#f8f8f8]">
                        {hasRealImage(product.image) && (
                          <Image src={product.image} alt={product.name} fill sizes="44px" className="object-cover" />
                        )}
                      </div>
                      <span className="font-medium text-foreground truncate max-w-[220px]">{product.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-body whitespace-nowrap">{product.category?.name ?? '—'}</td>
                  <td className="px-3 py-3 text-body whitespace-nowrap">{formatPrice(product)}</td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <StockBadge stock={totalStock(product)} />
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`text-xs font-semibold px-2 py-1 rounded shrink-0 ${
                        product.is_archived
                          ? 'bg-[#f0f0f0] text-body'
                          : product.is_active
                            ? 'bg-[#e6f7e6] text-[#2a7a25]'
                            : 'bg-[#f0f0f0] text-body'
                      }`}
                    >
                      {product.is_archived ? 'Archivé' : product.is_active ? 'Actif' : 'Brouillon'}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <Link
                        href={`/vendeur/produits/${product.slug}/modifier`}
                        className="shrink-0 text-sm font-semibold text-primary hover:underline whitespace-nowrap"
                      >
                        Modifier
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(product)}
                        disabled={archivingSlug === product.slug}
                        className="shrink-0 text-sm font-medium text-body hover:text-foreground transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {product.is_archived ? 'Désarchiver' : 'Archiver'}
                      </button>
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-6 flex justify-center">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <button
                  type="button"
                  onClick={() => handlePageChange(Math.max(1, page - 1))}
                  disabled={page === 1}
                  aria-label="Page précédente"
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-[3px] transition-colors ${
                    page === 1 ? 'opacity-40 cursor-not-allowed text-body' : 'hover:bg-[#f0f0f0] text-foreground'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </PaginationItem>

              {pageNumbers.map((pageNum, idx) =>
                pageNum === 'ellipsis' ? (
                  <PaginationItem key={`ellipsis-${idx}`}>
                    <PaginationEllipsis />
                  </PaginationItem>
                ) : (
                  <PaginationItem key={pageNum}>
                    <button
                      type="button"
                      onClick={() => handlePageChange(pageNum)}
                      aria-label={`Page ${pageNum}`}
                      aria-current={page === pageNum ? 'page' : undefined}
                      className={`min-w-9 h-9 px-3 rounded-[3px] text-sm font-medium transition-colors ${
                        page === pageNum ? 'bg-primary text-white' : 'hover:bg-[#f0f0f0] text-foreground'
                      }`}
                    >
                      {pageNum}
                    </button>
                  </PaginationItem>
                )
              )}

              <PaginationItem>
                <button
                  type="button"
                  onClick={() => handlePageChange(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  aria-label="Page suivante"
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-[3px] transition-colors ${
                    page === totalPages ? 'opacity-40 cursor-not-allowed text-body' : 'hover:bg-[#f0f0f0] text-foreground'
                  }`}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </div>
  );
};

export default ProduitsPage;
