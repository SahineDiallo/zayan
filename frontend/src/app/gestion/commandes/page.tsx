'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import useSWR from 'swr';
import { useAdminOrders } from '@/src/hooks/useAdminAnalytics';
import { apiClient } from '@/src/lib/apiClient';
import { Skeleton } from '@/src/components/ui/skeleton';

const F = (n: number | string | null | undefined) => (n == null ? '—' : Math.round(Number(n)).toLocaleString('fr-FR'));
const D = (s: string | null) =>
  s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

const STATUS_CLS: Record<string, string> = {
  DELIVERED: 'text-[#1baf7a]',
  CANCELLED: 'text-discount',
  PENDING: 'text-amber-600',
};

const STATUS_OPTIONS = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const PAGE = 50;
const th = 'px-3 py-2 text-left text-xs font-semibold text-body whitespace-nowrap';
const td = 'px-3 py-2.5 text-sm text-foreground whitespace-nowrap';

interface OrderDetailItem {
  pkId: string;
  product_name: string;
  variant_details: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  status_display: string;
}

interface OrderDetail {
  order_number: string;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_quartier: string;
  status_display: string;
  payment_status_display: string;
  payment_method: string;
  subtotal: number;
  shipping_cost: number;
  total: number;
  notes: string;
  items: OrderDetailItem[];
  created_at: string;
}

function OrderDetailDrawer({ orderNumber, onClose }: { orderNumber: string; onClose: () => void }) {
  const { data: order, isLoading } = useSWR<OrderDetail>(
    `/orders/${orderNumber}/`, (url: string) => apiClient.get<OrderDetail>(url),
  );

  return (
    <>
      <div className="fixed inset-0 z-[70] bg-black/40" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-[71] flex w-full max-w-[560px] flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between border-b border-[#eee] p-5">
          <div>
            <h3 className="text-lg font-bold text-foreground">{orderNumber}</h3>
            {order && <p className="text-xs text-body">{D(order.created_at)}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="rounded-full p-1.5 text-body hover:bg-[#f0f0f0] hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          {isLoading || !order ? (
            <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-6" />)}</div>
          ) : (
            <>
              <section className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wide text-body">Client</h4>
                <p className="text-foreground">{order.customer_name}</p>
                <p className="text-body">{order.customer_phone}</p>
                {order.customer_email && <p className="text-body">{order.customer_email}</p>}
              </section>

              <section className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wide text-body">Livraison</h4>
                <p className="text-body">{order.shipping_address}, {order.shipping_city}</p>
                {order.shipping_quartier && <p className="text-body">{order.shipping_quartier}</p>}
              </section>

              <section className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wide text-body">Statut</h4>
                <p className="text-foreground">{order.status_display} · {order.payment_status_display} ({order.payment_method})</p>
              </section>

              <section className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wide text-body mb-1">Articles</h4>
                {order.items.map((item) => (
                  <div key={item.pkId} className="flex justify-between gap-3 border-b border-[#f2f2f2] py-1.5">
                    <span>
                      {item.quantity} × {item.product_name}{item.variant_details ? ` (${item.variant_details})` : ''}
                      <span className="block text-xs text-body">{item.status_display}</span>
                    </span>
                    <span className="font-semibold text-foreground shrink-0">{F(item.line_total)} F</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 text-body">
                  <span>Produits</span><span>{F(order.subtotal)} F</span>
                </div>
                <div className="flex justify-between text-body">
                  <span>Livraison</span><span>{F(order.shipping_cost)} F</span>
                </div>
                <div className="flex justify-between font-bold text-foreground pt-1">
                  <span>Total</span><span>{F(order.total)} F</span>
                </div>
              </section>

              {order.notes && (
                <section className="space-y-1">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-body">Notes</h4>
                  <p className="text-body">{order.notes}</p>
                </section>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}

const AdminCommandesPage = () => {
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  const { data, isLoading } = useAdminOrders({
    status, payment_method: paymentMethod, search, limit: PAGE, offset,
  });
  const rows = data?.results ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Commandes</h1>
        <p className="mt-1 text-sm text-body">
          {total} commande{total > 1 ? 's' : ''} combinant plusieurs boutiques — les commandes à réconcilier entre vendeurs.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setOffset(0); }}
          placeholder="N° commande, client, téléphone..."
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm w-64"
        />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }}
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm">
          <option value="">Tous statuts</option>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setOffset(0); }}
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm">
          <option value="">Tous paiements</option>
          {['WAVE', 'CASH', 'ORANGE_MONEY', 'FREEMONEY'].map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#eee] bg-white">
        {isLoading ? (
          <div className="p-4 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-body">Aucune commande.</p>
        ) : (
          <table className="w-full">
            <thead><tr className="border-b border-[#f0f0f0]">
              <th className={th}>Date</th><th className={th}>N°</th><th className={th}>Client</th>
              <th className={th}>Boutique(s)</th><th className={th}>Articles</th>
              <th className={th}>Paiement</th><th className={th}>Statut</th><th className={th}>Total</th>
            </tr></thead>
            <tbody>
              {rows.map((o) => (
                <tr
                  key={o.order_number}
                  onClick={() => setSelected(o.order_number)}
                  className="cursor-pointer border-b border-[#f5f5f5] last:border-0 hover:bg-[#fafafa]"
                >
                  <td className={`${td} text-xs text-body`}>{D(o.created_at)}</td>
                  <td className={`${td} font-mono text-xs`}>{o.order_number}</td>
                  <td className={td}>{o.customer_name}</td>
                  <td className={td}>{o.vendors.join(', ') || '—'}</td>
                  <td className={td}>{o.item_count}</td>
                  <td className={td}>{o.payment_method}</td>
                  <td className={`${td} font-medium ${STATUS_CLS[o.status] ?? ''}`}>{o.status_display}</td>
                  <td className={`${td} font-semibold`}>{F(o.total)} F</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {total > PAGE && (
        <div className="flex items-center justify-between text-sm">
          <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}
            className="rounded-md border border-[#e0e0e0] px-3 py-1.5 disabled:opacity-50">Précédent</button>
          <span className="text-body">{offset + 1}–{Math.min(offset + PAGE, total)} / {total}</span>
          <button type="button" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}
            className="rounded-md border border-[#e0e0e0] px-3 py-1.5 disabled:opacity-50">Suivant</button>
        </div>
      )}

      {selected && <OrderDetailDrawer orderNumber={selected} onClose={() => setSelected(null)} />}
    </div>
  );
};

export default AdminCommandesPage;
