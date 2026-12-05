'use client';

import { useCallback, useMemo, useState } from 'react';
import debounce from 'lodash/debounce';
import {
  ChevronLeft, ChevronRight, Clock, Download, Eye, Plus, Printer, Receipt, Search, ShieldCheck, Wallet,
} from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { deltaPct, useVendorOrders, useVendorSalesSummary } from '@/src/hooks/useVendorOrders';
import { useVendorProductCategories } from '@/src/hooks/useVendorProducts';
import { apiClient } from '@/src/lib/apiClient';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import { getPageNumbers } from '@/src/lib/pagination';
import Select from '@/src/components/ui/select';
import DateField from '@/src/components/ui/dateField';
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/src/components/ui/pagination';
import { CockpitStat } from '@/src/components/cockpit/Card';
import { Skeleton, SkeletonTableRows } from '@/src/components/ui/skeleton';
import OrderStatusBadge from '@/src/components/vendeur/OrderStatusBadge';
import PaymentStatusBadge from '@/src/components/vendeur/PaymentStatusBadge';
import ChannelBadge from '@/src/components/vendeur/ChannelBadge';
import OrderDetailSheet from '@/src/components/vendeur/OrderDetailSheet';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import type { VendorOrder, OrderStatus, OrderChannel, PosPaymentMethod } from '@/src/lib/api';

import { vendorHref } from '@/src/lib/shopUrl';
const AVATAR_TINTS = [
  'bg-cockpit-primary-fixed text-cockpit-primary-container',
  'bg-cockpit-secondary-container text-cockpit-secondary',
  'bg-cockpit-tertiary-container/20 text-cockpit-tertiary',
];
const avatarTint = (name: string) => AVATAR_TINTS[name.charCodeAt(0) % AVATAR_TINTS.length];
const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '—';

const DATE_PRESETS: { key: string; label: string; days: number }[] = [
  { key: 'today', label: "Aujourd'hui", days: 0 },
  { key: '7d', label: '7 Derniers Jours', days: 6 },
  { key: '30d', label: '30 Derniers Jours', days: 29 },
];
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

function printOrderReceipt(order: VendorOrder, vendorName: string) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string
  ));
  const fcfa = (n: string | number) => `${Math.round(Number(n)).toLocaleString('fr-FR')} FCFA`;
  const rows = order.items.map((it) => `
    <div class="row">
      <span>${it.quantity} × ${esc(it.product_name)}${it.variant_details ? ` (${esc(it.variant_details)})` : ''}</span>
      <span class="r">${fcfa(it.line_total)}</span>
    </div>`).join('');

  const html = `<!doctype html><html><head><meta charset="utf-8" />
<title>Reçu ${esc(order.order_number)}</title>
<style>
  @page { margin: 4mm; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; width: 76mm; margin: 0; padding: 4mm; color: #171717; }
  h1 { font-size: 14px; text-align: center; margin: 0 0 2px; }
  .meta { text-align: center; font-size: 10px; color: #666; margin: 0 0 10px; }
  .kv { font-size: 11px; margin: 1px 0; }
  .kv b { display: inline-block; min-width: 62px; }
  .sep { border-top: 1px dashed #999; margin: 8px 0; }
  .row { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px solid #eee; font-size: 12px; }
  .row .r { font-weight: 600; white-space: nowrap; }
  .tot { display: flex; justify-content: space-between; font-weight: 700; font-size: 13px; margin-top: 8px; }
  .thanks { text-align: center; font-size: 10px; color: #666; margin-top: 14px; }
</style></head><body>
  <h1>${esc(vendorName)}</h1>
  <p class="meta">${new Date().toLocaleString('fr-FR')}</p>
  <p class="kv"><b>Commande</b> ${esc(order.order_number)}</p>
  <p class="kv"><b>Client</b> ${esc(order.customer_name)}</p>
  <p class="kv"><b>Téléphone</b> ${esc(order.customer_phone)}</p>
  <p class="kv"><b>Canal</b> ${esc(order.channel_display)}</p>
  <div class="sep"></div>
  ${rows}
  <div class="tot"><span>Total</span><span>${fcfa(order.vendor_total)}</span></div>
  <p class="thanks">Reçu de vente — Zayan</p>
</body></html>`;

  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.onload = () => { w.focus(); w.print(); };
}

const CSV_PAGE_SIZE = 100;
const CSV_MAX_PAGES = 20;

async function exportOrdersCsv(filterParams: {
  search?: string; status?: string; channel?: string; paymentMethod?: string;
  category?: string; startDate?: string; endDate?: string; ordering?: string;
}) {
  const qs = new URLSearchParams();
  if (filterParams.search) qs.set('search', filterParams.search);
  if (filterParams.status) qs.set('status', filterParams.status);
  if (filterParams.channel) qs.set('channel', filterParams.channel);
  if (filterParams.paymentMethod) qs.set('payment_method', filterParams.paymentMethod);
  if (filterParams.category) qs.set('category', filterParams.category);
  if (filterParams.startDate) qs.set('start_date', filterParams.startDate);
  if (filterParams.endDate) qs.set('end_date', filterParams.endDate);
  if (filterParams.ordering) qs.set('ordering', filterParams.ordering);
  qs.set('page_size', String(CSV_PAGE_SIZE));

  const rows: VendorOrder[] = [];
  for (let page = 1; page <= CSV_MAX_PAGES; page += 1) {
    qs.set('page', String(page));
    const data = await apiClient.get<{ results: VendorOrder[]; next: string | null } | VendorOrder[]>(
      `/orders/mine/?${qs.toString()}`
    );
    const pageRows = Array.isArray(data) ? data : data.results;
    rows.push(...pageRows);
    const hasNext = !Array.isArray(data) && Boolean(data.next);
    if (!hasNext) break;
  }

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const header = ['Date', 'N° commande', 'Client', 'Téléphone', 'Canal', 'Paiement', 'Articles', 'Statut', 'Total FCFA'];
  const lines = rows.map((o) => [
    new Date(o.created_at).toLocaleString('fr-FR'),
    o.order_number,
    o.customer_name,
    o.customer_phone,
    o.channel_display,
    o.payment_method,
    String(o.items.length),
    o.status_display,
    String(Math.round(o.vendor_total)),
  ].map(esc).join(','));
  const csv = [header.map(esc).join(','), ...lines].join('\n');

  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ventes-${isoDate(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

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
  const [exporting, setExporting] = useState(false);
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const statusParam = status === 'all' ? undefined : status;
  const channelParam = channel === 'all' ? undefined : channel;
  const paymentMethodParam = paymentMethod === 'all' ? undefined : paymentMethod;
  const filterParams = {
    search, status: statusParam, channel: channelParam, paymentMethod: paymentMethodParam,
    category: category || undefined, startDate, endDate,
  };
  const { orders, count: totalOrderCount, totalPages, isLoading, refresh } = useVendorOrders({ page, ordering, ...filterParams });
  const summary = useVendorSalesSummary(filterParams);
  const { categories } = useVendorProductCategories();
  const hasFiltersApplied =
    search !== '' || status !== 'all' || channel !== 'all' || paymentMethod !== 'all' ||
    category !== '' || startDate !== '' || endDate !== '';

  const applyDatePreset = (preset: typeof DATE_PRESETS[number]) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - preset.days);
    setStartDate(isoDate(start));
    setEndDate(isoDate(end));
    setActivePreset(preset.key);
    setPage(1);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportOrdersCsv({ ...filterParams, ordering });
    } finally {
      setExporting(false);
    }
  };

  const totalCount = summary.total.count;
  const onlineMix = totalCount > 0 ? (summary.online.count / totalCount) * 100 : 0;
  const posMix = totalCount > 0 ? (summary.pos.count / totalCount) * 100 : 0;
  const avgBasket = totalCount > 0 ? summary.total.revenue / totalCount : 0;
  const totalDelta = deltaPct(summary.total.revenue, summary.previous?.total.revenue);
  const onlineDelta = deltaPct(summary.online.revenue, summary.previous?.online.revenue);
  const posDelta = deltaPct(summary.pos.revenue, summary.previous?.pos.revenue);

  // Real, but scoped to the currently loaded page of orders (no dedicated
  // aggregation endpoint exists for this yet) — described as such in the
  // insight card copy rather than implied to be a full-history stat.
  const digitalOrders = orders.filter((o) => o.payment_method === 'WAVE' || o.payment_method === 'ORANGE_MONEY');
  const waveOrders = orders.filter((o) => o.payment_method === 'WAVE');
  const wavePageShare = digitalOrders.length > 0 ? (waveOrders.length / digitalOrders.length) * 100 : null;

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
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-cockpit-on-surface-variant/70 mb-1">
            Rapports &amp; Revenus <span className="mx-1 text-cockpit-outline-variant">/</span> Cockpit Marchand
          </p>
          <div className="flex items-center gap-2.5">
            <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Ventes & Transactions</h1>
            <span className="text-[11px] font-semibold text-cockpit-on-surface-variant bg-cockpit-surface-container px-2 py-0.5 rounded-full">
              Temps Réel
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 text-cockpit-on-surface shadow-sm hover:bg-cockpit-surface-container transition-all text-sm font-semibold disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-cockpit-primary-container" />
            {exporting ? 'Export...' : 'Exporter CSV / Excel'}
          </button>
          <a
            href={vendorHref('/vendeur/caisse')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cockpit-primary-container text-white shadow-sm hover:bg-cockpit-primary transition-all text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Nouvelle Vente Caisse
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <CockpitStat
          label="Total ventes"
          value={summary.isLoading ? <Skeleton className="h-7 w-24" /> : formatFCFA(summary.total.revenue)}
          hint={`${summary.total.count} transaction${summary.total.count > 1 ? 's' : ''} payée${summary.total.count > 1 ? 's' : ''}`}
          icon={<Wallet className="w-4 h-4" />}
          iconBg="bg-cockpit-primary-fixed/50"
          trend={totalDelta !== null ? { direction: totalDelta >= 0 ? 'up' : 'down', label: `${totalDelta >= 0 ? '+' : ''}${totalDelta.toFixed(1)}%` } : undefined}
          progressPct={100}
        />
        <CockpitStat
          label="Ventes en ligne"
          value={summary.isLoading ? <Skeleton className="h-7 w-24" /> : formatFCFA(summary.online.revenue)}
          hint={
            <span className="flex items-center justify-between">
              <span>{summary.online.count} commande{summary.online.count > 1 ? 's' : ''} Web & App</span>
              {onlineDelta !== null && (
                <span className="text-cockpit-success font-semibold">{onlineDelta >= 0 ? '+' : ''}{onlineDelta.toFixed(1)}%</span>
              )}
            </span>
          }
          icon={<Clock className="w-4 h-4" />}
          iconBg="bg-cockpit-secondary-container/60"
          iconColor="text-cockpit-secondary"
          badge={
            <span className="font-cockpit-body text-xs font-semibold rounded-full px-1.5 py-0.5 text-cockpit-primary-container bg-cockpit-primary-fixed/40">
              {onlineMix.toFixed(1)}% mix
            </span>
          }
          progressPct={onlineMix}
        />
        <CockpitStat
          label="Vente en magasin (POS)"
          value={summary.isLoading ? <Skeleton className="h-7 w-24" /> : formatFCFA(summary.pos.revenue)}
          hint={
            <span className="flex items-center justify-between">
              <span>{summary.pos.count} ticket{summary.pos.count > 1 ? 's' : ''} caisse physique{summary.pos.count > 1 ? 's' : ''}</span>
              {posDelta !== null && (
                <span className="text-cockpit-success font-semibold">{posDelta >= 0 ? '+' : ''}{posDelta.toFixed(1)}%</span>
              )}
            </span>
          }
          icon={<ShieldCheck className="w-4 h-4" />}
          iconBg="bg-cockpit-tertiary-container/20"
          iconColor="text-cockpit-tertiary"
          badge={
            <span className="font-cockpit-body text-xs font-semibold rounded-full px-1.5 py-0.5 text-cockpit-on-surface-variant bg-cockpit-surface-container">
              {posMix.toFixed(1)}% mix
            </span>
          }
          progressPct={posMix}
        />
        <CockpitStat
          label="Panier moyen"
          value={summary.isLoading ? <Skeleton className="h-7 w-24" /> : formatFCFA(avgBasket)}
          hint="Global, tous canaux confondus"
          icon={<Receipt className="w-4 h-4" />}
          iconBg="bg-cockpit-primary-fixed/30"
          badge={
            <span className="font-cockpit-body text-xs font-semibold rounded-full px-1.5 py-0.5 text-cockpit-on-surface-variant bg-cockpit-surface-container">
              Global
            </span>
          }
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

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold uppercase text-cockpit-on-surface-variant/70 mr-1">Période :</span>
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyDatePreset(preset)}
              className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                activePreset === preset.key
                  ? 'bg-cockpit-primary-container text-white'
                  : 'bg-cockpit-surface-container text-cockpit-on-surface-variant hover:bg-cockpit-surface-high'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className={`${cockpitLabelClass} mb-0 shrink-0`}>Du</label>
            <DateField
              value={startDate}
              onChange={(e) => { setStartDate(e.target.value); setActivePreset(null); setPage(1); }}
              wrapperClassName="w-auto"
              className={cockpitInputClass}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className={`${cockpitLabelClass} mb-0 shrink-0`}>Au</label>
            <DateField
              value={endDate}
              onChange={(e) => { setEndDate(e.target.value); setActivePreset(null); setPage(1); }}
              wrapperClassName="w-auto"
              className={cockpitInputClass}
            />
          </div>
          {(startDate || endDate) && (
            <button
              type="button"
              onClick={() => { setStartDate(''); setEndDate(''); setActivePreset(null); setPage(1); }}
              className="text-sm text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
            >
              Effacer les dates
            </button>
          )}
        </div>
      </div>

      {!isLoading && orders.length > 0 && (
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Historique des transactions</h2>
            <span className="text-xs font-semibold text-cockpit-on-surface-variant bg-cockpit-surface-container px-2.5 py-1 rounded-full">
              {totalOrderCount} commande{totalOrderCount > 1 ? 's' : ''}
            </span>
          </div>
          {totalPages > 1 && (
            <span className="text-sm text-cockpit-on-surface-variant">Page {page} sur {totalPages}</span>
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
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs uppercase shrink-0 ${avatarTint(order.customer_name)}`}>
                      {initials(order.customer_name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-cockpit-on-surface font-semibold truncate">{order.customer_name}</p>
                      <p className="text-xs text-cockpit-on-surface-variant">{order.customer_phone}</p>
                    </div>
                  </div>
                  <p className="font-cockpit-body text-base font-bold text-cockpit-primary-container shrink-0">
                    {formatFCFA(order.vendor_total)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap mt-2">
                  <PaymentStatusBadge status={order.payment_status} label={order.payment_status_display} />
                  {distinctItemStatuses(order).map(({ status: s, label }) => (
                    <OrderStatusBadge key={s} status={s} label={label} />
                  ))}
                  <ChannelBadge channel={order.channel} showOnline />
                </div>
                <div className="flex items-center justify-between text-xs text-cockpit-on-surface-variant pt-2 mt-2 border-t border-cockpit-outline-variant/20">
                  <span>{formatDate(order.created_at)} • {order.items.length} article{order.items.length > 1 ? 's' : ''}</span>
                  <span className="flex items-center gap-2">
                    {paymentMethodLabel(order.payment_method)}
                    <Printer
                      className="w-3.5 h-3.5 text-cockpit-on-surface-variant"
                      onClick={(e) => { e.stopPropagation(); printOrderReceipt(order, vendor?.name ?? ''); }}
                    />
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Desktop — data table */}
          <div className="hidden sm:block border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[900px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="px-3 py-3">Date &amp; heure</th>
                  <th className="px-3 py-3">Client</th>
                  <th className="px-3 py-3">Canal</th>
                  <th className="px-3 py-3">Paiement</th>
                  <th className="px-3 py-3">Panier</th>
                  <th className="px-3 py-3">Livraison / Statut</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                {orders.map((order) => {
                  const isCancelled = distinctItemStatuses(order).some(({ status: s }) => s === 'CANCELLED');
                  return (
                  <tr key={order.pkId} className="hover:bg-cockpit-surface-low transition-colors">
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                      <div>{formatDate(order.created_at)}</div>
                      <div className="text-xs text-cockpit-on-surface-variant/70">
                        {new Date(order.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} • #{order.order_number}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs uppercase shrink-0 ${avatarTint(order.customer_name)}`}>
                          {initials(order.customer_name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-cockpit-on-surface truncate max-w-[160px]">{order.customer_name}</p>
                          <p className="text-xs text-cockpit-on-surface-variant">{order.customer_phone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <ChannelBadge channel={order.channel} showOnline />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <PaymentStatusBadge status={order.payment_status} label={order.payment_status_display} />
                      <p className="text-xs text-cockpit-on-surface-variant mt-1">{paymentMethodLabel(order.payment_method)}</p>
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
                    <td className={`px-3 py-3 text-right font-semibold whitespace-nowrap ${isCancelled ? 'text-cockpit-on-surface-variant line-through' : 'text-cockpit-on-surface'}`}>
                      {formatFCFA(order.vendor_total)}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openOrder(order)}
                          title="Voir les détails"
                          className="p-1.5 rounded-lg text-cockpit-primary-container hover:bg-cockpit-primary-fixed/40 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => printOrderReceipt(order, vendor?.name ?? '')}
                          title="Imprimer reçu"
                          className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors"
                        >
                          <Printer className="w-4 h-4" />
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

      {!isLoading && orders.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <div className="bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 p-4 rounded-xl shadow-sm flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cockpit-primary-fixed flex items-center justify-center text-cockpit-primary-container shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-cockpit-on-surface">Pic de vente quotidien</h4>
              <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
                Le suivi des créneaux horaires arrive bientôt — cette carte affichera vos heures de pointe dès que Zayan aura assez d&apos;historique.
              </p>
            </div>
          </div>
          <div className="bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 p-4 rounded-xl shadow-sm flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1ba8e5]/10 flex items-center justify-center text-[#007cb5] shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-cockpit-on-surface">Wave : moyen préféré</h4>
              <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
                {wavePageShare !== null
                  ? `Wave représente ${wavePageShare.toFixed(0)}% des paiements digitaux affichés sur cette page.`
                  : 'Pas encore assez de ventes digitales sur cette page pour calculer une répartition.'}
              </p>
            </div>
          </div>
          <div className="bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 p-4 rounded-xl shadow-sm flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cockpit-tertiary-container/20 flex items-center justify-center text-cockpit-tertiary shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-cockpit-on-surface">Clôture caisse POS</h4>
              <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
                La réconciliation automatique de caisse n&apos;est pas encore disponible — vérifiez vos tickets du jour dans l&apos;onglet Caisse.
              </p>
            </div>
          </div>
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
