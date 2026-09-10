'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import debounce from 'lodash/debounce';
import { ChevronLeft, ChevronRight, Search, ShoppingBag } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorOrders } from '@/src/hooks/useVendorOrders';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import { getPageNumbers } from '@/src/lib/pagination';
import Select from '@/src/components/ui/select';
import DateField from '@/src/components/ui/dateField';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/src/components/ui/pagination';
import { SkeletonTableRows } from '@/src/components/ui/skeleton';
import OrderStatusBadge from '@/src/components/vendeur/OrderStatusBadge';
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
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-lg font-bold text-foreground">Commandes</h2>
      </div>

      {error && (
        <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      {selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center gap-3 mb-4 border border-[#e0e0e0] rounded-[5px] px-4 py-3 bg-[#f8f8f8]">
          <p className="text-sm font-medium text-foreground shrink-0">{selectedIds.size} sélectionnée(s)</p>
          <div className="flex items-center gap-2 ml-auto">
            <Select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}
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
              className="shrink-0 text-sm font-semibold text-primary hover:underline disabled:opacity-50"
            >
              Appliquer
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="shrink-0 text-sm text-body hover:text-foreground transition-colors"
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
              placeholder="Rechercher (n° commande, client, téléphone)..."
              className={`${inputClass} pl-9`}
            />
          </div>
          <Select
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as StatusFilter)}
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
            wrapperClassName="w-full sm:w-44 shrink-0"
          >
            <option value="all">Tous les canaux</option>
            <option value="ONLINE">En ligne</option>
            <option value="POS">Vente en magasin</option>
          </Select>
          <Select
            value={ordering}
            onChange={(e) => handleOrderingChange(e.target.value)}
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
          <table className="w-full text-sm min-w-[880px]">
            <thead>
              <tr className="border-b border-[#f0f0f0] text-left text-xs font-semibold text-body uppercase tracking-wide">
                <th className="w-10 px-3 py-3" />
                <th className="px-3 py-3">Commande</th>
                <th className="px-3 py-3">Client</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Livraison</th>
                <th className="px-3 py-3">Articles</th>
                <th className="px-3 py-3">Statut</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              <SkeletonTableRows rows={6} columns={9} hasThumbnail={false} />
            </tbody>
          </table>
        </div>
      ) : orders.length === 0 ? (
        <div className="border border-dashed border-[#e0e0e0] rounded-[5px] py-16 text-center">
          <ShoppingBag className="w-10 h-10 text-body mx-auto mb-3" />
          {hasFiltersApplied ? (
            <>
              <p className="text-body mb-4">Aucune commande ne correspond à cette recherche.</p>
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
                className="text-sm font-semibold text-primary hover:underline"
              >
                Réinitialiser les filtres
              </button>
            </>
          ) : (
            <p className="text-body">Vous n&apos;avez pas encore reçu de commande.</p>
          )}
        </div>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] overflow-x-auto">
          <table className="w-full text-sm min-w-[880px]">
            <thead>
              <tr className="border-b border-[#f0f0f0] text-left text-xs font-semibold text-body uppercase tracking-wide">
                <th className="w-10 px-3 py-3">
                  <input ref={selectAllRef} type="checkbox" checked={allOnPageSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-black" />
                </th>
                <th className="px-3 py-3">Commande</th>
                <th className="px-3 py-3">Client</th>
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">Livraison</th>
                <th className="px-3 py-3">Articles</th>
                <th className="px-3 py-3">Statut</th>
                <th className="px-3 py-3 text-right">Total</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              {orders.map((order) => (
                <tr key={order.pkId} className="hover:bg-[#f8f8f8] transition-colors">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(order.pkId)}
                      onChange={() => toggleOne(order.pkId)}
                      className="w-4 h-4 accent-black"
                    />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <p className="font-medium text-foreground">#{order.order_number}</p>
                    {order.channel === 'POS' && (
                      <div className="mt-1">
                        <ChannelBadge channel={order.channel} />
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-foreground truncate max-w-[160px]">{order.customer_name}</p>
                    <p className="text-xs text-body">{order.customer_phone}</p>
                  </td>
                  <td className="px-3 py-3 text-body whitespace-nowrap">{formatDate(order.created_at)}</td>
                  <td className="px-3 py-3 text-body whitespace-nowrap">
                    {order.shipping_quartier ? `${order.shipping_quartier}, ` : ''}{order.shipping_city}
                  </td>
                  <td className="px-3 py-3 text-body whitespace-nowrap">
                    {order.items.length} article{order.items.length > 1 ? 's' : ''}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {distinctItemStatuses(order).map(({ status: s, label }) => (
                        <OrderStatusBadge key={s} status={s} label={label} />
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-semibold text-foreground whitespace-nowrap">
                    {Number(order.vendor_total).toLocaleString('fr-FR')} FCFA
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openOrder(order)}
                      className="shrink-0 text-sm font-semibold text-primary hover:underline whitespace-nowrap"
                    >
                      Voir
                    </button>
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
