'use client';

import Image from 'next/image';
import { useCallback, useMemo, useState } from 'react';
import debounce from 'lodash/debounce';
import { Boxes, ChevronLeft, ChevronRight, CircleDollarSign, PackageX, Search, TriangleAlert } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorInventory } from '@/src/hooks/useVendorInventory';
import { useVendorProductCategories } from '@/src/hooks/useVendorProducts';
import { hasRealImage } from '@/src/lib/utils';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { getPageNumbers } from '@/src/lib/pagination';
import Select from '@/src/components/ui/select';
import DateField from '@/src/components/ui/dateField';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/src/components/ui/pagination';
import { Skeleton, SkeletonTableRows } from '@/src/components/ui/skeleton';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import type { StockStatus } from '@/src/lib/api';

type StatusFilter = 'all' | 'low' | 'out';

const fmt = (n: number) => Math.round(n).toLocaleString('fr-FR');
const fmtFCFA = (n: number) => `${fmt(n)} FCFA`;

const STOCK_STATUS_CLASSES: Record<StockStatus, string> = {
  out: 'bg-cockpit-error-container text-cockpit-error',
  low: 'bg-cockpit-warning-container text-cockpit-warning',
  ok: 'text-cockpit-on-surface-variant',
};

const InventairePage = () => {
  const { vendor } = useVendor();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [category, setCategory] = useState('');
  const [ordering, setOrdering] = useState('stock');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const { rows, summary, totalPages, isLoading } = useVendorInventory({
    page,
    search,
    stockStatus: statusFilter,
    ordering,
    startDate,
    endDate,
    category,
  });
  const { categories } = useVendorProductCategories();
  const hasFiltersApplied =
    search !== '' || statusFilter !== 'all' || startDate !== '' || endDate !== '' || category !== '';

  const debouncedSetSearch = useMemo(
    () =>
      debounce((value: string) => {
        setSearch(value);
        setPage(1);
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
    setStatusFilter(value);
    setPage(1);
  };

  const handleCategoryChange = (value: string) => {
    setCategory(value);
    setPage(1);
  };

  const handleOrderingChange = (value: string) => {
    setOrdering(value);
    setPage(1);
  };

  const pageNumbers = getPageNumbers(page, totalPages);

  if (!vendor?.my_permissions?.products) return <NoSectionAccess />;

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Inventaire</h1>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <div className="border border-cockpit-outline-variant/40 rounded-xl p-5 flex items-center gap-3">
          <CircleDollarSign className="w-7 h-7 text-cockpit-primary-container shrink-0" strokeWidth={1.5} />
          <div className="min-w-0 w-full">
            {summary ? (
              <p className="font-cockpit-display text-base sm:text-lg font-bold text-cockpit-on-surface leading-tight break-words">
                {fmtFCFA(summary.total_stock_value)}
              </p>
            ) : (
              <Skeleton className="h-5 w-20 mb-1" />
            )}
            <p className="text-xs text-cockpit-on-surface-variant">Valeur totale du stock</p>
          </div>
        </div>
        <div className="border border-cockpit-outline-variant/40 rounded-xl p-5 flex items-center gap-3">
          <Boxes className="w-7 h-7 text-cockpit-primary-container shrink-0" strokeWidth={1.5} />
          <div className="min-w-0 w-full">
            {summary ? (
              <p className="font-cockpit-display text-base sm:text-lg font-bold text-cockpit-on-surface leading-tight break-words">
                {fmt(summary.total_units_in_stock)}
              </p>
            ) : (
              <Skeleton className="h-5 w-14 mb-1" />
            )}
            <p className="text-xs text-cockpit-on-surface-variant">Unités en stock</p>
          </div>
        </div>
        <div className="border border-cockpit-outline-variant/40 rounded-xl p-5 flex items-center gap-3">
          <PackageX className="w-7 h-7 text-cockpit-primary-container shrink-0" strokeWidth={1.5} />
          <div className="min-w-0 w-full">
            {summary ? (
              <p className="font-cockpit-display text-base sm:text-lg font-bold text-cockpit-on-surface leading-tight break-words">
                {fmt(summary.out_of_stock_count)}
              </p>
            ) : (
              <Skeleton className="h-5 w-10 mb-1" />
            )}
            <p className="text-xs text-cockpit-on-surface-variant">Ruptures de stock</p>
          </div>
        </div>
        <div className="border border-cockpit-outline-variant/40 rounded-xl p-5 flex items-center gap-3">
          <TriangleAlert className="w-7 h-7 text-cockpit-primary-container shrink-0" strokeWidth={1.5} />
          <div className="min-w-0 w-full">
            {summary ? (
              <p className="font-cockpit-display text-base sm:text-lg font-bold text-cockpit-on-surface leading-tight break-words">
                {fmt(summary.low_stock_count)}
              </p>
            ) : (
              <Skeleton className="h-5 w-10 mb-1" />
            )}
            <p className="text-xs text-cockpit-on-surface-variant">Stock faible</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cockpit-on-surface-variant" />
          <input
            type="text"
            value={searchInput}
            onChange={handleSearchChange}
            placeholder="Rechercher un produit ou un SKU..."
            className={`${cockpitInputClass} pl-9`}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => handleStatusChange(e.target.value as StatusFilter)}
          className={cockpitSelectClass}
          wrapperClassName="w-full sm:w-44 shrink-0"
        >
          <option value="all">Tous les statuts</option>
          <option value="low">Stock faible</option>
          <option value="out">Épuisé</option>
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
          value={ordering}
          onChange={(e) => handleOrderingChange(e.target.value)}
          className={cockpitSelectClass}
          wrapperClassName="w-full sm:w-52 shrink-0"
        >
          <option value="stock">Stock (croissant)</option>
          <option value="-stock">Stock (décroissant)</option>
          <option value="-stock_value">Valeur (décroissant)</option>
          <option value="name">Nom (A → Z)</option>
          <option value="-name">Nom (Z → A)</option>
        </Select>
      </div>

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
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="px-3 py-3">Produit</th>
                  <th className="px-3 py-3">Emplacement</th>
                  <th className="px-3 py-3">Stock</th>
                  <th className="px-3 py-3">Ventes moy./mois</th>
                  <th className="px-3 py-3">Stock restant (mois)</th>
                  <th className="px-3 py-3">Valeur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                <SkeletonTableRows rows={6} columns={6} hasCheckbox={false} hasTrailingAction={false} />
              </tbody>
            </table>
          </div>
        </>
      ) : rows.length === 0 ? (
        <div className="border border-dashed border-cockpit-outline-variant/40 rounded-xl py-16 text-center">
          <Boxes className="w-10 h-10 text-cockpit-on-surface-variant mx-auto mb-3" />
          {hasFiltersApplied ? (
            <>
              <p className="text-cockpit-on-surface-variant mb-4">Aucun article ne correspond à cette recherche.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearch('');
                  setStatusFilter('all');
                  setCategory('');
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
            <p className="text-cockpit-on-surface-variant">Aucun article en stock pour le moment.</p>
          )}
        </div>
      ) : (
        <>
          {/* Mobile — card list */}
          <div className="sm:hidden space-y-3">
            {rows.map((row) => (
              <div key={row.pkId} className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4">
                <div className="flex items-center gap-3">
                  <div className="relative w-11 h-11 shrink-0 rounded-xl overflow-hidden bg-cockpit-surface-low">
                    {hasRealImage(row.product_image) && (
                      <Image src={row.product_image} alt={row.product_name} fill sizes="44px" className="object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-cockpit-on-surface truncate">{row.product_name}</p>
                    <p className="text-xs text-cockpit-on-surface-variant truncate">
                      {[row.sku, row.variant_details].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                  <p className={`font-semibold shrink-0 ${STOCK_STATUS_CLASSES[row.stock_status]}`}>
                    {row.stock}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-3 mt-3 border-t border-cockpit-outline-variant/20">
                  <div>
                    <p className="text-cockpit-on-surface-variant">Emplacement</p>
                    <p className="text-cockpit-on-surface font-medium truncate">{row.location || '—'}</p>
                  </div>
                  <div>
                    <p className="text-cockpit-on-surface-variant">Ventes moy./mois</p>
                    <p className="text-cockpit-on-surface font-medium">{row.avg_monthly_sales}</p>
                  </div>
                  <div>
                    <p className="text-cockpit-on-surface-variant">Stock restant (mois)</p>
                    <p className={`font-medium ${STOCK_STATUS_CLASSES[row.stock_status]}`}>
                      {row.months_remaining === null ? '—' : row.months_remaining}
                    </p>
                  </div>
                  <div>
                    <p className="text-cockpit-on-surface-variant">Valeur</p>
                    <p className="text-cockpit-on-surface font-medium truncate">{fmtFCFA(row.stock_value)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop — data table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead>
                <tr className="border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="px-3 py-3">Produit</th>
                  <th className="px-3 py-3">Emplacement</th>
                  <th className="px-3 py-3">Stock</th>
                  <th className="px-3 py-3">Ventes moy./mois</th>
                  <th className="px-3 py-3">Stock restant (mois)</th>
                  <th className="px-3 py-3">Valeur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                {rows.map((row) => (
                  <tr key={row.pkId} className="hover:bg-cockpit-surface-low transition-colors">
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative w-11 h-11 shrink-0 rounded-xl overflow-hidden bg-cockpit-surface-low">
                          {hasRealImage(row.product_image) && (
                            <Image src={row.product_image} alt={row.product_name} fill sizes="44px" className="object-cover" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-cockpit-on-surface truncate max-w-[240px]">{row.product_name}</p>
                          <p className="text-xs text-cockpit-on-surface-variant truncate max-w-[240px]">
                            {[row.sku, row.variant_details].filter(Boolean).join(' · ') || '—'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">{row.location || '—'}</td>
                    <td className={`px-3 py-3 font-medium whitespace-nowrap ${STOCK_STATUS_CLASSES[row.stock_status]}`}>
                      {row.stock}
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">{row.avg_monthly_sales}</td>
                    <td className={`px-3 py-3 whitespace-nowrap ${STOCK_STATUS_CLASSES[row.stock_status]}`}>
                      {row.months_remaining === null ? '—' : row.months_remaining}
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">{fmtFCFA(row.stock_value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {totalPages > 1 && (
        <div className="mt-6 flex justify-center">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, page - 1))}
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
                      onClick={() => setPage(pageNum)}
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
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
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
        </div>
      )}
    </div>
  );
};

export default InventairePage;
