'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import debounce from 'lodash/debounce';
import { ChevronLeft, ChevronRight, Search, ShoppingBag } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorOrders } from '@/src/hooks/useVendorOrders';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { getPageNumbers } from '@/src/lib/pagination';
import Select from '@/src/components/ui/select';
import DateField from '@/src/components/ui/dateField';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/src/components/ui/pagination';
import { Skeleton, SkeletonTableRows } from '@/src/components/ui/skeleton';
import OrderStatusBadge from '@/src/components/vendeur/OrderStatusBadge';
import PaymentStatusBadge from '@/src/components/vendeur/PaymentStatusBadge';
import ChannelBadge from '@/src/components/vendeur/ChannelBadge';
import OrderDetailSheet from '@/src/components/vendeur/OrderDetailSheet';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import type { VendorOrder, OrderStatus, OrderChannel } from '@/src/lib/api';

type StatusFilter = OrderStatus | 'all';
type ChannelFilter = OrderChannel | 'all';

// Excludes REFUNDED — matching OrderDetailSheet's own status dropdown, which
// treats refunds as a separate flow not offered as a plain status change.
const BULK_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'PENDING', label: 'En attente' },
  { value: 'CONFIRMED', label: 'Confirmée' },
  { value: 'PROCESSING', label: 'En cours de traitement' },
  { value: 'SHIPPED', label: 'Expédiée' },
  { value: 'DELIVERED', label: 'Livrée' },
  { value: 'CANCELLED', label: 'Annulée' },
];

const ALL_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  ...BULK_STATUS_OPTIONS,
  { value: 'REFUNDED', label: 'Remboursée' },
];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

const distinctItemStatuses = (order: VendorOrder): { status: OrderStatus; label: string }[] => {
  const seen = new Map<OrderStatus, string>();
  order.items.forEach((item) => {
    if (!seen.has(item.status)) seen.set(item.status, item.status_display);
  });
  return Array.from(seen.entries()).map(([status, label]) => ({ status, label }));
};

const CommandesPage = () => {
  const { vendor } = useVendor();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [channel, setChannel] = useState<ChannelFilter>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>('CONFIRMED');
  const [bulkLoading, setBulkLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const statusParam = status === 'all' ? undefined : status;
  const channelParam = channel === 'all' ? undefined : channel;
  const { orders, totalPages, isLoading, refresh } = useVendorOrders({
    page, search, status: statusParam, channel: channelParam, startDate, endDate, ordering,
  });
  const hasFiltersApplied = search !== '' || status !== 'all' || channel !== 'all' || startDate !== '' || endDate !== '';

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

  const handleChannelChange = (value: ChannelFilter) => {
    setChannel(value);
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

  const allOnPageSelected = orders.length > 0 && orders.every((o) => selectedIds.has(o.pkId));
  const someOnPageSelected = orders.some((o) => selectedIds.has(o.pkId));
  const selectAllRef = useRef<HTMLInputElement>(null);
  if (selectAllRef.current) {
    selectAllRef.current.indeterminate = someOnPageSelected && !allOnPageSelected;
  }

  const toggleSelectAll = () => {
    if (allOnPageSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(orders.map((o) => o.pkId)));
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

  const openOrder = (order: VendorOrder) => {
    setSelectedOrderId(order.pkId);
    setSheetOpen(true);
  };

  const selectedOrder = orders.find((o) => o.pkId === selectedOrderId) ?? null;

  const handleBulkStatusChange = async () => {
    const label = BULK_STATUS_OPTIONS.find((o) => o.value === bulkStatus)?.label ?? bulkStatus;
    const confirmed = confirm(`Changer le statut de ${selectedIds.size} commande(s) vers « ${label} » ?`);
    if (!confirmed) return;
    setError(null);
    setBulkLoading(true);
    try {
      await apiClient.post('/order-items/bulk/', { status: bulkStatus, order_ids: [...selectedIds] });
      setSelectedIds(new Set());
      await refresh();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'effectuer cette action groupée."));
    } finally {
      setBulkLoading(false);
    }
  };

  const pageNumbers = getPageNumbers(page, totalPages);

  if (!vendor?.my_permissions?.orders) return <NoSectionAccess />;

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Commandes</h1>
      </div>

      {error && (
        <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center gap-3 mb-4 border border-cockpit-outline-variant/40 rounded-xl px-4 py-3 bg-cockpit-surface-low">
          <p className="text-sm font-medium text-cockpit-on-surface shrink-0">{selectedIds.size} sélectionnée(s)</p>
          <div className="flex items-center gap-2 ml-auto">
            <Select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}
              className={cockpitSelectClass}
              wrapperClassName="w-52"
            >
              {BULK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>Statut : {opt.label}</option>
              ))}
            </Select>
            <button
              type="button"
              onClick={handleBulkStatusChange}
              disabled={bulkLoading}
              className="shrink-0 text-sm font-semibold text-cockpit-primary-container hover:underline disabled:opacity-50"
            >
              Appliquer
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="shrink-0 text-sm text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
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
              placeholder="Rechercher (n° commande, client, téléphone)..."
              className={`${cockpitInputClass} pl-9`}
            />
          </div>
          <Select
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as StatusFilter)}
            className={cockpitSelectClass}
            wrapperClassName="w-full sm:w-52 shrink-0"
          >
            <option value="all">Tous les statuts</option>
            {ALL_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </Select>
          <Select
            value={channel}
            onChange={(e) => handleChannelChange(e.target.value as ChannelFilter)}
            className={cockpitSelectClass}
            wrapperClassName="w-full sm:w-44 shrink-0"
          >
            <option value="all">Tous les canaux</option>
            <option value="ONLINE">En ligne</option>
            <option value="POS">Vente en magasin</option>
          </Select>
          <Select
            value={ordering}
            onChange={(e) => handleOrderingChange(e.target.value)}
            className={cockpitSelectClass}
            wrapperClassName="w-full sm:w-48 shrink-0"
          >
            <option value="-created_at">Plus récent</option>
            <option value="created_at">Plus ancien</option>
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
              <div key={i} className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
          {/* Desktop skeleton — table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[880px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="w-10 px-3 py-3" />
                  <th className="px-3 py-3">Commande</th>
                  <th className="px-3 py-3">Client</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Livraison</th>
                  <th className="px-3 py-3">Articles</th>
                  <th className="px-3 py-3">Paiement</th>
                  <th className="px-3 py-3">Livraison / Statut</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                <SkeletonTableRows rows={6} columns={10} hasThumbnail={false} />
              </tbody>
            </table>
          </div>
        </>
      ) : orders.length === 0 ? (
        <div className="border border-dashed border-cockpit-outline-variant/40 rounded-xl py-16 text-center">
          <ShoppingBag className="w-10 h-10 text-cockpit-on-surface-variant mx-auto mb-3" />
          {hasFiltersApplied ? (
            <>
              <p className="text-cockpit-on-surface-variant mb-4">Aucune commande ne correspond à cette recherche.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearch('');
                  setStatus('all');
                  setChannel('all');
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
            <p className="text-cockpit-on-surface-variant">Vous n&apos;avez pas encore reçu de commande.</p>
          )}
        </div>
      ) : (
        <>
          {/* Mobile — card list */}
          <div className="sm:hidden space-y-3">
            {orders.map((order) => (
              <div key={order.pkId} className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4">
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(order.pkId)}
                    onChange={() => toggleOne(order.pkId)}
                    className="w-4 h-4 accent-cockpit-primary-container shrink-0 mt-0.5"
                  />
                  <button type="button" onClick={() => openOrder(order)} className="flex-1 min-w-0 text-left">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-cockpit-on-surface">#{order.order_number}</p>
                        <p className="text-cockpit-on-surface-variant text-sm truncate">{order.customer_name}</p>
                        <p className="text-xs text-cockpit-on-surface-variant">{order.customer_phone}</p>
                      </div>
                      <p className="font-cockpit-body text-base font-bold text-cockpit-primary-container shrink-0">
                        {Number(order.vendor_total).toLocaleString('fr-FR')} FCFA
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-2">
                      <PaymentStatusBadge status={order.payment_status} label={order.payment_status_display} />
                      {distinctItemStatuses(order).map(({ status: s, label }) => (
                        <OrderStatusBadge key={s} status={s} label={label} />
                      ))}
                      {order.channel === 'POS' && <ChannelBadge channel={order.channel} />}
                    </div>
                    <div className="flex items-center justify-between text-xs text-cockpit-on-surface-variant pt-2 mt-2 border-t border-cockpit-outline-variant/20">
                      <span>{formatDate(order.created_at)} • {order.items.length} article{order.items.length > 1 ? 's' : ''}</span>
                      <span className="truncate max-w-[45%] text-right">
                        {order.shipping_quartier ? `${order.shipping_quartier}, ` : ''}{order.shipping_city}
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop — data table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[880px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="w-10 px-3 py-3">
                    <input ref={selectAllRef} type="checkbox" checked={allOnPageSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-cockpit-primary-container" />
                  </th>
                  <th className="px-3 py-3">Commande</th>
                  <th className="px-3 py-3">Client</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Livraison</th>
                  <th className="px-3 py-3">Articles</th>
                  <th className="px-3 py-3">Paiement</th>
                  <th className="px-3 py-3">Livraison / Statut</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                {orders.map((order) => (
                  <tr key={order.pkId} className="hover:bg-cockpit-surface-low transition-colors">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(order.pkId)}
                        onChange={() => toggleOne(order.pkId)}
                        className="w-4 h-4 accent-cockpit-primary-container"
                      />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-medium text-cockpit-on-surface">#{order.order_number}</p>
                      {order.channel === 'POS' && (
                        <div className="mt-1">
                          <ChannelBadge channel={order.channel} />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-cockpit-on-surface truncate max-w-[160px]">{order.customer_name}</p>
                      <p className="text-xs text-cockpit-on-surface-variant">{order.customer_phone}</p>
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">{formatDate(order.created_at)}</td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                      {order.shipping_quartier ? `${order.shipping_quartier}, ` : ''}{order.shipping_city}
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                      {order.items.length} article{order.items.length > 1 ? 's' : ''}
                    </td>
                    <td className="px-3 py-3">
                      <PaymentStatusBadge status={order.payment_status} label={order.payment_status_display} />
                      <p className="text-xs text-cockpit-on-surface-variant mt-1 whitespace-nowrap">{order.payment_method_display}</p>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {distinctItemStatuses(order).map(({ status: s, label }) => (
                          <OrderStatusBadge key={s} status={s} label={label} />
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-cockpit-on-surface whitespace-nowrap">
                      {Number(order.vendor_total).toLocaleString('fr-FR')} FCFA
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openOrder(order)}
                        className="shrink-0 text-sm font-semibold text-cockpit-primary-container hover:underline whitespace-nowrap"
                      >
                        Voir
                      </button>
                    </td>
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
        </div>
      )}

      <OrderDetailSheet
        order={selectedOrder}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onChange={refresh}
      />
    </div>
  );
};

export default CommandesPage;
