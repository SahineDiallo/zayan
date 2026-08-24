'use client';

import { useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorOrders } from '@/src/hooks/useVendorOrders';
import OrderStatusBadge from '@/src/components/vendeur/OrderStatusBadge';
import OrderDetailSheet from '@/src/components/vendeur/OrderDetailSheet';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import type { VendorOrder, OrderStatus } from '@/src/lib/api';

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
  const { orders, isLoading, refresh } = useVendorOrders();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Derived from `orders` (not a frozen snapshot) so the Sheet reflects the
  // latest status immediately after a PATCH + refresh, without closing it.
  const selectedOrder = orders.find((o) => o.pkId === selectedOrderId) ?? null;

  const openOrder = (order: VendorOrder) => {
    setSelectedOrderId(order.pkId);
    setSheetOpen(true);
  };

  if (!vendor?.my_permissions?.orders) return <NoSectionAccess />;

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-lg font-bold text-foreground">Commandes</h2>
      </div>

      {isLoading ? (
        <p className="text-body text-sm py-10 text-center">Chargement...</p>
      ) : orders.length === 0 ? (
        <div className="border border-dashed border-[#e0e0e0] rounded-[5px] py-16 text-center">
          <ShoppingBag className="w-10 h-10 text-body mx-auto mb-3" />
          <p className="text-body">Vous n&apos;avez pas encore reçu de commande.</p>
        </div>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0]">
          {orders.map((order) => (
            <button
              key={order.pkId}
              type="button"
              onClick={() => openOrder(order)}
              className="w-full flex items-center gap-4 p-3 text-left hover:bg-[#f8f8f8] transition-colors"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">
                  #{order.order_number} · {order.customer_name}
                </p>
                <p className="text-xs text-body">
                  {formatDate(order.created_at)} · {order.items.length} article{order.items.length > 1 ? 's' : ''}
                </p>
              </div>
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                {distinctItemStatuses(order).map(({ status, label }) => (
                  <OrderStatusBadge key={status} status={status} label={label} />
                ))}
              </div>
              <span className="text-sm font-semibold text-foreground shrink-0">
                {Number(order.vendor_total).toLocaleString('fr-FR')} FCFA
              </span>
            </button>
          ))}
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
