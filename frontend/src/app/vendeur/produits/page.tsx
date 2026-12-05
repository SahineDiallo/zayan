'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';
import debounce from 'lodash/debounce';
import {
  AlertTriangle, ChevronLeft, ChevronRight, Copy, Download, Package, Plus, Search, Trash2, TrendingUp, Upload,
} from 'lucide-react';
import ImportProductsModal from '@/src/components/vendeur/ImportProductsModal';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorProducts, useVendorProductCategories } from '@/src/hooks/useVendorProducts';
import { useVendorInventory } from '@/src/hooks/useVendorInventory';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { hasRealImage } from '@/src/lib/utils';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { getPageNumbers } from '@/src/lib/pagination';
import Select from '@/src/components/ui/select';
import DateField from '@/src/components/ui/dateField';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/src/components/ui/pagination';
import { CockpitStat } from '@/src/components/cockpit/Card';
import { Skeleton, SkeletonTableRows } from '@/src/components/ui/skeleton';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import PlanLockedBanner from '@/src/components/vendeur/PlanLockedBanner';
import { usePlanGate } from '@/src/hooks/usePlanGate';
import type { Product } from '@/src/lib/api';
import { vendorHref } from '@/src/lib/shopUrl';

type StatusFilter = 'all' | 'active' | 'draft' | 'archived';
type StockFilter = 'all' | 'in_stock' | 'low' | 'out';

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
const PAGE_SIZE = 24; // mirrors StandardResultsSetPagination.page_size (catalog/views.py)
const HEALTHY_STOCK_REFERENCE = 40; // progress-bar denominator, matches the mockup's visual scale

const stockBarColor = (stock: number) =>
  stock === 0 ? 'bg-cockpit-error' : stock < LOW_STOCK_THRESHOLD ? 'bg-cockpit-warning' : 'bg-cockpit-success';

const StockBadge = ({ stock }: { stock: number }) => {
  if (stock === 0) {
    return <span className="text-xs font-semibold px-2 py-1 rounded shrink-0 bg-cockpit-error-container text-cockpit-error">Épuisé</span>;
  }
  if (stock < LOW_STOCK_THRESHOLD) {
    return <span className="text-xs font-semibold px-2 py-1 rounded shrink-0 bg-cockpit-warning-container text-cockpit-warning">Stock faible ({stock})</span>;
  }
  return <span className="text-xs font-semibold px-2 py-1 rounded shrink-0 bg-cockpit-secondary-container text-cockpit-secondary">{stock} en stock</span>;
};

const StockCell = ({ stock }: { stock: number }) => (
  <div className="min-w-[110px]">
    <StockBadge stock={stock} />
    <div className="w-full bg-cockpit-surface-container h-1 rounded-full mt-1.5 overflow-hidden">
      <div
        className={`h-full rounded-full ${stockBarColor(stock)}`}
        style={{ width: `${Math.min(100, (stock / HEALTHY_STOCK_REFERENCE) * 100)}%` }}
      />
    </div>
  </div>
);

const rowTint = (stock: number) =>
  stock === 0 ? 'bg-cockpit-error-container/20' : stock < LOW_STOCK_THRESHOLD ? 'bg-cockpit-warning-container/20' : '';

const ProduitsPage = () => {
  const { vendor } = useVendor();
  const gate = usePlanGate();
  const router = useRouter();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkLoading, setBulkLoading] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [archivingSlug, setArchivingSlug] = useState<string | null>(null);
  const [duplicatingSlug, setDuplicatingSlug] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isActive = status === 'all' || status === 'archived' ? undefined : status === 'active';
  const isArchived = status === 'archived' ? true : status === 'all' ? undefined : false;
  const stockStatus = stockFilter === 'all' ? undefined : stockFilter;
  const { products, count, totalPages, isLoading, refresh } = useVendorProducts({
    page, search, ordering, isActive, isArchived, startDate, endDate, category, stockStatus,
  });
  const { categories } = useVendorProductCategories();
  const { summary: inventorySummary, rows: inventoryRows } = useVendorInventory({ ordering: '-stock_value' });
  const hasFiltersApplied =
    search !== '' || status !== 'all' || startDate !== '' || endDate !== '' || category !== '' || stockFilter !== 'all';

  // Real, derived from the loaded inventory rows (per-variant sales velocity
  // from the last INVENTORY_SALES_WINDOW_DAYS) — the mockup's "Top Ventes"
  // leaderboard, driven by actual data rather than placeholder numbers.
  const topSellers = useMemo(
    () => [...inventoryRows].sort((a, b) => b.avg_monthly_sales - a.avg_monthly_sales).slice(0, 2),
    [inventoryRows]
  );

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

  const handleStockFilterChange = (value: StockFilter) => {
    setStockFilter(value);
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

  const handleDuplicate = async (product: Product) => {
    setError(null);
    setDuplicatingSlug(product.slug);
    try {
      await apiClient.post(`/products/${product.slug}/duplicate/`);
      await refresh();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de dupliquer ce produit.'));
    } finally {
      setDuplicatingSlug(null);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (isActive !== undefined) qs.set('is_active', String(isActive));
      if (isArchived !== undefined) qs.set('is_archived', String(isArchived));
      if (category) qs.set('category', category);
      if (startDate) qs.set('start_date', startDate);
      if (endDate) qs.set('end_date', endDate);
      if (stockStatus) qs.set('stock_status', stockStatus);
      if (ordering) qs.set('ordering', ordering);
      qs.set('page_size', '100');

      const allProducts: Product[] = [];
      for (let p = 1; p <= 20; p += 1) {
        qs.set('page', String(p));
        const data = await apiClient.get<{ results: Product[]; next: string | null } | Product[]>(
          `/products/mine/?${qs.toString()}`
        );
        const pageRows = Array.isArray(data) ? data : data.results;
        allProducts.push(...pageRows);
        const hasNext = !Array.isArray(data) && Boolean(data.next);
        if (!hasNext) break;
      }

      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      const header = ['Nom', 'SKU', 'Catégorie', 'Prix', 'Stock', 'Statut'];
      const lines = allProducts.map((p) => [
        p.name,
        p.sku || '',
        p.category?.name ?? '',
        formatPrice(p),
        String(totalStock(p)),
        p.is_archived ? 'Archivé' : p.is_active ? 'Actif' : 'Brouillon',
      ].map(esc).join(','));
      const csv = [header.map(esc).join(','), ...lines].join('\n');
      const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `produits-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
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

  const newProductHref = vendorHref('/vendeur/produits/nouveau');

  return (
    <div className="font-cockpit-body">
      <PlanLockedBanner limitKey="products" />
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Gestion des Produits & Inventaire</h1>
          <p className="text-sm text-cockpit-on-surface-variant mt-1">
            Gérez vos articles, niveaux de stocks et statuts de publication.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 text-cockpit-on-surface shadow-sm hover:bg-cockpit-surface-container transition-all text-sm font-semibold disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-cockpit-primary-container" />
            {exporting ? 'Export...' : 'Exporter CSV'}
          </button>
          <button
            type="button"
            onClick={() => void gate.withRoom('products', () => setShowImportModal(true))}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 text-cockpit-on-surface shadow-sm hover:bg-cockpit-surface-container transition-all text-sm font-semibold"
          >
            <Upload className="w-4 h-4 text-cockpit-primary-container" />
            Importer
          </button>
          <Link
            href={newProductHref}
            onClick={(event) => {
              // Offre pleine : le message de montée au lieu d'un formulaire refusé.
              if (!gate.isFull('products')) return;
              event.preventDefault();
              void gate.withRoom('products', () => router.push(newProductHref));
            }}
            className="inline-flex items-center gap-2 bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-4 py-2.5 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Nouveau produit
          </Link>
        </div>
      </div>

      {error && (
        <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <CockpitStat
          label="Catalogue actif"
          value={count}
          unit="produits référencés"
          hint={`${categories.length} catégorie${categories.length > 1 ? 's' : ''} active${categories.length > 1 ? 's' : ''}`}
        />
        <CockpitStat
          label="Valeur marchande"
          value={inventorySummary ? `${Math.round(inventorySummary.total_stock_value).toLocaleString('fr-FR')}` : <Skeleton className="h-7 w-24" />}
          unit="FCFA"
          hint="Calculé au prix de vente"
          progressPct={inventorySummary ? Math.min(100, (inventorySummary.total_stock_value / 5_000_000) * 100) : undefined}
        />
        <CockpitStat
          label="Alertes stock"
          value={inventorySummary ? inventorySummary.out_of_stock_count + inventorySummary.low_stock_count : <Skeleton className="h-7 w-10" />}
          icon={<AlertTriangle className="w-4 h-4" />}
          hint={inventorySummary ? `${inventorySummary.out_of_stock_count} rupture • ${inventorySummary.low_stock_count} faible(s)` : undefined}
          badge={
            inventorySummary && (inventorySummary.out_of_stock_count + inventorySummary.low_stock_count) > 0 ? (
              <button
                type="button"
                onClick={() => handleStockFilterChange('low')}
                className="font-cockpit-body text-xs font-semibold rounded-full px-1.5 py-0.5 text-cockpit-error bg-cockpit-error-container"
              >
                Filtrer
              </button>
            ) : undefined
          }
          className={inventorySummary && (inventorySummary.out_of_stock_count + inventorySummary.low_stock_count) > 0 ? 'ring-1 ring-cockpit-error/20' : undefined}
        />
        <CockpitStat
          label="Top ventes (90j)"
          value={
            topSellers.length > 0 ? (
              <div className="space-y-1">
                {topSellers.map((row) => (
                  <div key={row.pkId} className="flex items-center justify-between text-sm font-medium">
                    <span className="truncate max-w-[120px] font-cockpit-body text-cockpit-on-surface">{row.product_name}</span>
                    <span className="text-cockpit-primary-container font-semibold shrink-0 ml-2">{row.avg_monthly_sales}/mois</span>
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-base text-cockpit-on-surface-variant font-normal">Pas encore de ventes</span>
            )
          }
          icon={<TrendingUp className="w-4 h-4" />}
        />
      </div>

      {selectedIds.size > 0 ? (
        <div className="flex items-center gap-3 mb-4 border border-cockpit-outline-variant/40 rounded-xl px-4 py-3 bg-cockpit-surface-low">
          <p className="text-sm font-medium text-cockpit-on-surface">{selectedIds.size} sélectionné(s)</p>
          <div className="flex items-center gap-4 ml-auto">
            <button
              type="button"
              onClick={() => handleBulkAction('activate')}
              disabled={bulkLoading}
              className="text-sm font-semibold text-cockpit-primary-container hover:underline disabled:opacity-50"
            >
              Activer
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('deactivate')}
              disabled={bulkLoading}
              className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors disabled:opacity-50"
            >
              Désactiver
            </button>
            {status === 'archived' ? (
              <button
                type="button"
                onClick={() => handleBulkAction('unarchive')}
                disabled={bulkLoading}
                className="text-sm font-semibold text-cockpit-primary-container hover:underline disabled:opacity-50"
              >
                Désarchiver
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleBulkAction('archive')}
                disabled={bulkLoading}
                className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors disabled:opacity-50"
              >
                Archiver
              </button>
            )}
            <button
              type="button"
              onClick={() => handleBulkAction('delete')}
              disabled={bulkLoading}
              className="text-sm font-semibold text-cockpit-error hover:underline disabled:opacity-50"
            >
              Supprimer
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-sm text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cockpit-on-surface-variant" />
            <input
              type="text"
              value={searchInput}
              onChange={handleSearchChange}
              placeholder="Rechercher un produit..."
              className={`${cockpitInputClass} pl-9`}
            />
          </div>
          <Select
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as StatusFilter)}
            className={cockpitSelectClass}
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
            className={cockpitSelectClass}
            wrapperClassName="w-full sm:w-48 shrink-0"
          >
            <option value="">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c.pkId} value={c.slug}>{c.name}</option>
            ))}
          </Select>
          <Select
            value={stockFilter}
            onChange={(e) => handleStockFilterChange(e.target.value as StockFilter)}
            className={cockpitSelectClass}
            wrapperClassName="w-full sm:w-48 shrink-0"
          >
            <option value="all">Tous les stocks</option>
            <option value="in_stock">En stock (≥ 5)</option>
            <option value="low">Stock faible (&lt; 5)</option>
            <option value="out">Rupture totale</option>
          </Select>
          <Select
            value={ordering}
            onChange={(e) => handleOrderingChange(e.target.value)}
            className={cockpitSelectClass}
            wrapperClassName="w-full sm:w-48 shrink-0"
          >
            <option value="-created_at">Plus récent</option>
            <option value="created_at">Plus ancien</option>
            <option value="name">Nom (A → Z)</option>
            <option value="-name">Nom (Z → A)</option>
            <option value="stock_total">Stock : plus bas</option>
            <option value="-stock_total">Stock : plus haut</option>
          </Select>
        </div>
      )}

      {selectedIds.size === 0 && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
          <div className="flex items-center gap-2">
            <label className={`${cockpitLabelClass} mb-0 shrink-0`}>Du</label>
            <DateField
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setPage(1); }}
              wrapperClassName="w-auto"
              className={cockpitInputClass}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className={`${cockpitLabelClass} mb-0 shrink-0`}>Au</label>
            <DateField
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setPage(1); }}
              wrapperClassName="w-auto"
              className={cockpitInputClass}
            />
          </div>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => { setStartDate(''); setEndDate(''); setPage(1); }}
              className="text-sm text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
            >
              Effacer les dates
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <>
          {/* Mobile skeleton — card list */}
          <div className="sm:hidden space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 flex items-center gap-3">
                <Skeleton className="w-11 h-11 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            ))}
          </div>
          {/* Desktop skeleton — table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="w-10 px-3 py-3" />
                  <th className="px-3 py-3">Produit</th>
                  <th className="px-3 py-3">Catégorie</th>
                  <th className="px-3 py-3">Prix</th>
                  <th className="px-3 py-3">Stock</th>
                  <th className="px-3 py-3">Statut</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                <SkeletonTableRows rows={6} columns={7} />
              </tbody>
            </table>
          </div>
        </>
      ) : products.length === 0 ? (
        <div className="border border-dashed border-cockpit-outline-variant/40 rounded-xl py-16 text-center">
          <Package className="w-10 h-10 text-cockpit-on-surface-variant mx-auto mb-3" />
          {hasFiltersApplied ? (
            <>
              <p className="text-cockpit-on-surface-variant mb-4">Aucun produit ne correspond à cette recherche.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearch('');
                  setStatus('all');
                  setCategory('');
                  setStockFilter('all');
                  setStartDate('');
                  setEndDate('');
                  setPage(1);
                }}
                className="text-sm font-semibold text-cockpit-primary-container hover:underline"
              >
                Réinitialiser les filtres
              </button>
            </>
          ) : (
            <>
              <p className="text-cockpit-on-surface-variant mb-4">Vous n&apos;avez pas encore ajouté de produit.</p>
              <Link
                href={vendorHref('/vendeur/produits/nouveau')}
                className="inline-block bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-6 py-2.5 rounded-xl"
              >
                Ajouter mon premier produit
              </Link>
            </>
          )}
        </div>
      ) : (
        <>
          {/* Mobile — card list */}
          <div className="sm:hidden space-y-3">
            {products.map((product) => {
              const stock = totalStock(product);
              return (
                <div key={product.pkId} className={`rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 ${rowTint(stock)}`}>
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(product.pkId)}
                      onChange={() => toggleOne(product.pkId)}
                      className="w-4 h-4 accent-cockpit-primary-container shrink-0"
                    />
                    <div className="relative w-11 h-11 shrink-0 rounded-xl overflow-hidden bg-cockpit-surface-low">
                      {hasRealImage(product.image) && (
                        <Image src={product.image} alt={product.name} fill sizes="44px" className="object-cover" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={vendorHref(`/vendeur/produits/${product.slug}/modifier`)}
                        className="font-medium text-cockpit-on-surface truncate block hover:underline"
                      >
                        {product.name}
                      </Link>
                      <p className="text-xs text-cockpit-on-surface-variant truncate">
                        {product.sku ? `SKU: ${product.sku} • ` : ''}{product.category?.name ?? '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <span className="font-semibold text-cockpit-on-surface">{formatPrice(product)}</span>
                    <div className="flex items-center gap-2">
                      <StockBadge stock={stock} />
                      <span
                        className={`text-xs font-semibold px-2 py-1 rounded shrink-0 ${
                          product.is_archived
                            ? 'bg-cockpit-surface-container text-cockpit-on-surface-variant'
                            : product.is_active
                              ? 'bg-cockpit-success-container text-cockpit-success'
                              : 'bg-cockpit-surface-container text-cockpit-on-surface-variant'
                        }`}
                      >
                        {product.is_archived ? 'Archivé' : product.is_active ? 'Actif' : 'Brouillon'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 mt-3 border-t border-cockpit-outline-variant/20">
                    <Link
                      href={vendorHref(`/vendeur/produits/${product.slug}/modifier`)}
                      className="text-sm font-semibold text-cockpit-primary-container hover:underline"
                    >
                      {stock === 0 ? 'Réapprovisionner' : 'Modifier'}
                    </Link>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(product)}
                        disabled={duplicatingSlug === product.slug}
                        aria-label="Dupliquer"
                        className="p-1.5 text-cockpit-on-surface-variant hover:bg-cockpit-surface-container rounded-lg transition-colors disabled:opacity-50"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(product)}
                        disabled={archivingSlug === product.slug}
                        className="text-sm font-medium text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors disabled:opacity-50"
                      >
                        {product.is_archived ? 'Désarchiver' : 'Archiver'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(product)}
                        disabled={deletingSlug === product.slug}
                        aria-label="Supprimer"
                        className="p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop — data table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="w-10 px-3 py-3">
                    <input ref={selectAllRef} type="checkbox" checked={allOnPageSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-cockpit-primary-container" />
                  </th>
                  <th className="px-3 py-3">Produit</th>
                  <th className="px-3 py-3">Catégorie</th>
                  <th className="px-3 py-3">Prix</th>
                  <th className="px-3 py-3">Stock</th>
                  <th className="px-3 py-3">Statut</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                {products.map((product) => {
                  const stock = totalStock(product);
                  return (
                    <tr key={product.pkId} className={`hover:bg-cockpit-surface-low transition-colors ${rowTint(stock)}`}>
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(product.pkId)}
                          onChange={() => toggleOne(product.pkId)}
                          className="w-4 h-4 accent-cockpit-primary-container"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-11 h-11 shrink-0 rounded-xl overflow-hidden bg-cockpit-surface-low">
                            {hasRealImage(product.image) && (
                              <Image src={product.image} alt={product.name} fill sizes="44px" className="object-cover" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-cockpit-on-surface truncate max-w-[220px]">{product.name}</p>
                            {product.sku && (
                              <p className="text-xs text-cockpit-on-surface-variant truncate max-w-[220px]">SKU: {product.sku}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">{product.category?.name ?? '—'}</td>
                      <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">{formatPrice(product)}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <StockCell stock={stock} />
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`text-xs font-semibold px-2 py-1 rounded shrink-0 ${
                            product.is_archived
                              ? 'bg-cockpit-surface-container text-cockpit-on-surface-variant'
                              : product.is_active
                                ? 'bg-cockpit-success-container text-cockpit-success'
                                : 'bg-cockpit-surface-container text-cockpit-on-surface-variant'
                          }`}
                        >
                          {product.is_archived ? 'Archivé' : product.is_active ? 'Actif' : 'Brouillon'}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-2">
                          {stock === 0 ? (
                            <Link
                              href={vendorHref(`/vendeur/produits/${product.slug}/modifier`)}
                              className="shrink-0 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-cockpit-error text-white hover:bg-cockpit-error/90 transition-colors whitespace-nowrap"
                            >
                              Réappro express
                            </Link>
                          ) : stock < LOW_STOCK_THRESHOLD ? (
                            <Link
                              href={vendorHref(`/vendeur/produits/${product.slug}/modifier`)}
                              className="shrink-0 text-xs font-bold px-2.5 py-1.5 rounded-lg bg-cockpit-warning text-white hover:bg-cockpit-warning/90 transition-colors whitespace-nowrap"
                            >
                              Réappro
                            </Link>
                          ) : (
                            <Link
                              href={vendorHref(`/vendeur/produits/${product.slug}/modifier`)}
                              className="shrink-0 text-sm font-semibold text-cockpit-primary-container hover:underline whitespace-nowrap"
                            >
                              Modifier
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDuplicate(product)}
                            disabled={duplicatingSlug === product.slug}
                            title="Dupliquer"
                            className="shrink-0 p-1.5 rounded-lg text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors disabled:opacity-50"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(product)}
                            disabled={archivingSlug === product.slug}
                            className="shrink-0 text-sm font-medium text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors whitespace-nowrap disabled:opacity-50"
                          >
                            {product.is_archived ? 'Désarchiver' : 'Archiver'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(product)}
                            disabled={deletingSlug === product.slug}
                            aria-label="Supprimer"
                            className="shrink-0 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {products.length > 0 && (
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-sm text-cockpit-on-surface-variant">
            Affichage de {(page - 1) * PAGE_SIZE + 1} à {(page - 1) * PAGE_SIZE + products.length} sur {count} produit{count > 1 ? 's' : ''}
          </p>
          {totalPages > 1 && (
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <button
                    type="button"
                    onClick={() => handlePageChange(Math.max(1, page - 1))}
                    disabled={page === 1}
                    aria-label="Page précédente"
                    className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors ${
                      page === 1 ? 'opacity-40 cursor-not-allowed text-cockpit-on-surface-variant' : 'hover:bg-cockpit-surface-container text-cockpit-on-surface'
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
                        className={`min-w-9 h-9 px-3 rounded-lg text-sm font-medium transition-colors ${
                          page === pageNum ? 'bg-cockpit-primary-container text-white' : 'hover:bg-cockpit-surface-container text-cockpit-on-surface'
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
                    className={`inline-flex items-center justify-center w-9 h-9 rounded-lg transition-colors ${
                      page === totalPages ? 'opacity-40 cursor-not-allowed text-cockpit-on-surface-variant' : 'hover:bg-cockpit-surface-container text-cockpit-on-surface'
                    }`}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
        </div>
      )}

      {showImportModal && vendor && (
        <ImportProductsModal
          vendorId={vendor.id}
          onClose={() => setShowImportModal(false)}
          onImported={refresh}
        />
      )}
    </div>
  );
};

export default ProduitsPage;
