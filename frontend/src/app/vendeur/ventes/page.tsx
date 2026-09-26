'use client';

import { useCallback, useMemo, useState } from 'react';
import debounce from 'lodash/debounce';
import { ChevronLeft, ChevronRight, Receipt, Search } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorOrders, useVendorSalesSummary } from '@/src/hooks/useVendorOrders';
import { useVendorProductCategories } from '@/src/hooks/useVendorProducts';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { getPageNumbers } from '@/src/lib/pagination';
import Select from '@/src/components/ui/select';
import DateField from '@/src/components/ui/dateField';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/src/components/ui/pagination';
import { CockpitStat } from '@/src/components/cockpit/Card';
import { Skeleton, SkeletonTableRows } from '@/src/components/ui/skeleton';
import OrderStatusBadge from '@/src/components/vendeur/OrderStatusBadge';
import ChannelBadge from '@/src/components/vendeur/ChannelBadge';
import OrderDetailSheet from '@/src/components/vendeur/OrderDetailSheet';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import type { VendorOrder, OrderStatus, OrderChannel, PosPaymentMethod } from '@/src/lib/api';

type StatusFilter = OrderStatus | 'all';
type ChannelFilter = OrderChannel | 'all';
type PaymentMethodFilter = PosPaymentMethod | 'all';

const ALL_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'PENDING', label: 'En attente' },
  { value: 'CONFIRMED', label: 'Confirmée' },
  { value: 'PROCESSING', label: 'En cours de traitement' },
  { value: 'SHIPPED', label: 'Expédiée' },
  { value: 'DELIVERED', label: 'Livrée' },
  { value: 'CANCELLED', label: 'Annulée' },
  { value: 'REFUNDED', label: 'Remboursée' },
];

const PAYMENT_METHOD_OPTIONS: { value: PosPaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Espèces' },
  { value: 'WAVE', label: 'Wave' },
  { value: 'ORANGE_MONEY', label: 'Orange Money' },
];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

const formatFCFA = (n: number) => `${Number(n).toLocaleString('fr-FR')} FCFA`;

const paymentMethodLabel = (method: string) =>
  PAYMENT_METHOD_OPTIONS.find((opt) => opt.value === method)?.label ?? method;

const distinctItemStatuses = (order: VendorOrder): { status: OrderStatus; label: string }[] => {
  const seen = new Map<OrderStatus, string>();
  order.items.forEach((item) => {
    if (!seen.has(item.status)) seen.set(item.status, item.status_display);
  });
  return Array.from(seen.entries()).map(([status, label]) => ({ status, label }));
};

const VentesPage = () => {
  const { vendor } = useVendor();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [channel, setChannel] = useState<ChannelFilter>('all');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodFilter>('all');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [ordering, setOrdering] = useState('-created_at');
  const [page, setPage] = useState(1);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const statusParam = status === 'all' ? undefined : status;
  const channelParam = channel === 'all' ? undefined : channel;
  const paymentMethodParam = paymentMethod === 'all' ? undefined : paymentMethod;
  const filterParams = {
    search, status: statusParam, channel: channelParam, paymentMethod: paymentMethodParam,
    category: category || undefined, startDate, endDate,
  };
  const { orders, totalPages, isLoading, refresh } = useVendorOrders({ page, ordering, ...filterParams });
  const summary = useVendorSalesSummary(filterParams);
  const { categories } = useVendorProductCategories();
  const hasFiltersApplied =
    search !== '' || status !== 'all' || channel !== 'all' || paymentMethod !== 'all' ||
    category !== '' || startDate !== '' || endDate !== '';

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
    setStatus(value);
    setPage(1);
  };

  const handleChannelChange = (value: ChannelFilter) => {
    setChannel(value);
    setPage(1);
  };

  const handlePaymentMethodChange = (value: PaymentMethodFilter) => {
    setPaymentMethod(value);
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

  const handlePageChange = (nextPage: number) => setPage(nextPage);

  const openOrder = (order: VendorOrder) => {
    setSelectedOrderId(order.pkId);
    setSheetOpen(true);
  };

  const selectedOrder = orders.find((o) => o.pkId === selectedOrderId) ?? null;
  const pageNumbers = getPageNumbers(page, totalPages);

  if (!vendor?.my_permissions?.orders) return <NoSectionAccess />;

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Ventes & Transactions</h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <CockpitStat
          label="Total"
          value={summary.isLoading ? <Skeleton className="h-7 w-24" /> : formatFCFA(summary.total.revenue)}
          hint={`${summary.total.count} vente${summary.total.count > 1 ? 's' : ''}`}
        />
        <CockpitStat
          label="En ligne"
          value={summary.isLoading ? <Skeleton className="h-7 w-24" /> : formatFCFA(summary.online.revenue)}
          hint={`${summary.online.count} vente${summary.online.count > 1 ? 's' : ''}`}
        />
        <CockpitStat
          label="Vente en magasin"
          value={summary.isLoading ? <Skeleton className="h-7 w-24" /> : formatFCFA(summary.pos.revenue)}
          hint={`${summary.pos.count} vente${summary.pos.count > 1 ? 's' : ''}`}
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-3">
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
          value={paymentMethod}
          onChange={(e) => handlePaymentMethodChange(e.target.value as PaymentMethodFilter)}
          className={cockpitSelectClass}
          wrapperClassName="w-full sm:w-48 shrink-0"
        >
          <option value="all">Tous les paiements</option>
          {PAYMENT_METHOD_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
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
          wrapperClassName="w-full sm:w-48 shrink-0"
        >
          <option value="-created_at">Plus récent</option>
          <option value="created_at">Plus ancien</option>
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
              <div key={i} className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
          {/* Desktop skeleton — table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Client</th>
                  <th className="px-3 py-3">Canal</th>
                  <th className="px-3 py-3">Paiement</th>
                  <th className="px-3 py-3">Articles</th>
                  <th className="px-3 py-3">Statut</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                <SkeletonTableRows rows={6} columns={8} hasCheckbox={false} hasThumbnail={false} />
              </tbody>
            </table>
          </div>
        </>
      ) : orders.length === 0 ? (
        <div className="border border-dashed border-cockpit-outline-variant/40 rounded-xl py-16 text-center">
          <Receipt className="w-10 h-10 text-cockpit-on-surface-variant mx-auto mb-3" />
          {hasFiltersApplied ? (
            <>
              <p className="text-cockpit-on-surface-variant mb-4">Aucune vente ne correspond à cette recherche.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearch('');
                  setStatus('all');
                  setChannel('all');
                  setPaymentMethod('all');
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
            <p className="text-cockpit-on-surface-variant">Vous n&apos;avez pas encore de vente.</p>
          )}
        </div>
      ) : (
        <>
          {/* Mobile — card list, one order per card, tap to open detail */}
          <div className="sm:hidden space-y-3">
            {orders.map((order) => (
              <button
                key={order.pkId}
                type="button"
                onClick={() => openOrder(order)}
                className="w-full text-left rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 active:scale-[0.99] transition-transform"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-cockpit-on-surface font-semibold truncate">{order.customer_name}</p>
                    <p className="text-xs text-cockpit-on-surface-variant">{order.customer_phone}</p>
                  </div>
                  <p className="font-cockpit-body text-base font-bold text-cockpit-primary-container shrink-0">
                    {formatFCFA(order.vendor_total)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  {distinctItemStatuses(order).map(({ status: s, label }) => (
                    <OrderStatusBadge key={s} status={s} label={label} />
                  ))}
                  <ChannelBadge channel={order.channel} showOnline />
                </div>
                <div className="flex items-center justify-between text-xs text-cockpit-on-surface-variant pt-2 mt-2 border-t border-cockpit-outline-variant/20">
                  <span>{formatDate(order.created_at)} • {order.items.length} article{order.items.length > 1 ? 's' : ''}</span>
                  <span>{paymentMethodLabel(order.payment_method)}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Desktop — data table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Client</th>
                  <th className="px-3 py-3">Canal</th>
                  <th className="px-3 py-3">Paiement</th>
                  <th className="px-3 py-3">Articles</th>
                  <th className="px-3 py-3">Statut</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                {orders.map((order) => (
                  <tr key={order.pkId} className="hover:bg-cockpit-surface-low transition-colors">
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">{formatDate(order.created_at)}</td>
                    <td className="px-3 py-3">
                      <p className="text-cockpit-on-surface truncate max-w-[160px]">{order.customer_name}</p>
                      <p className="text-xs text-cockpit-on-surface-variant">{order.customer_phone}</p>
                    </td>
                    <td className="px-3 py-3">
                      <ChannelBadge channel={order.channel} showOnline />
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                      {paymentMethodLabel(order.payment_method)}
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                      {order.items.length} article{order.items.length > 1 ? 's' : ''}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {distinctItemStatuses(order).map(({ status: s, label }) => (
                          <OrderStatusBadge key={s} status={s} label={label} />
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-cockpit-on-surface whitespace-nowrap">
                      {formatFCFA(order.vendor_total)}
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

export default VentesPage;
