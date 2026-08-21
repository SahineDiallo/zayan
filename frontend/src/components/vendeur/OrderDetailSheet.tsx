'use client';

import { useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/src/components/ui/sheet';
import Select from '@/src/components/ui/select';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import type { VendorOrder, OrderStatus } from '@/src/lib/api';

const STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'PENDING', label: 'En attente' },
  { value: 'CONFIRMED', label: 'Confirmée' },
  { value: 'PROCESSING', label: 'En cours de traitement' },
  { value: 'SHIPPED', label: 'Expédiée' },
  { value: 'DELIVERED', label: 'Livrée' },
  { value: 'CANCELLED', label: 'Annulée' },
];

interface OrderDetailSheetProps {
  order: VendorOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: () => void;
}

const OrderDetailSheet = ({ order, open, onOpenChange, onChange }: OrderDetailSheetProps) => {
  const [savingItemId, setSavingItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!order) return null;

  const handleStatusChange = async (itemPkId: string, nextStatus: OrderStatus) => {
    setSavingItemId(itemPkId);
    setError(null);
    try {
      await apiClient.patch(`/order-items/${itemPkId}/`, { status: nextStatus });
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de mettre à jour le statut.'));
    } finally {
      setSavingItemId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="bg-white w-full sm:max-w-md flex flex-col p-0">
        <SheetHeader className="p-5 border-b border-[#eee] text-left">
          <SheetTitle>Commande {order.order_number}</SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <p className="text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
              {error}
            </p>
          )}

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-body mb-2">Client</h3>
            <p className="text-sm text-foreground font-medium">{order.customer_name}</p>
            <p className="text-sm text-body">{order.customer_phone}</p>
            <p className="text-sm text-body">
              {order.shipping_quartier && `${order.shipping_quartier}, `}
              {order.shipping_address}, {order.shipping_city}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-body mb-3">Vos articles</h3>
            <div className="space-y-4">
              {order.items.map((item) => (
                <div key={item.pkId} className="border border-[#e0e0e0] rounded-[5px] p-3">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{item.product_name}</p>
                      {item.variant_details && <p className="text-xs text-body">{item.variant_details}</p>}
                      <p className="text-xs text-body">
                        Qté {item.quantity} · {Number(item.unit_price).toLocaleString('fr-FR')} FCFA / unité
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-foreground shrink-0">
                      {Number(item.line_total).toLocaleString('fr-FR')} FCFA
                    </span>
                  </div>
                  <Select
                    value={item.status}
                    onChange={(e) => handleStatusChange(item.pkId, e.target.value as OrderStatus)}
                    disabled={savingItemId === item.pkId}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </Select>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="p-5 border-t border-[#eee] flex items-center justify-between">
          <span className="text-sm text-body">Votre total</span>
          <span className="text-lg font-semibold text-foreground">
            {Number(order.vendor_total).toLocaleString('fr-FR')} FCFA
          </span>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default OrderDetailSheet;
