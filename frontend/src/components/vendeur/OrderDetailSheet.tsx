'use client';

import { useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/src/components/ui/sheet';
import Select from '@/src/components/ui/select';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { vendorRejectOrder } from '@/src/hooks/useClaims';
import type { VendorOrder, OrderStatus } from '@/src/lib/api';

const EARLY_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PROCESSING']);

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
  const [rejecting, setRejecting] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  if (!order) return null;

  const canReject = order.items.some(
    (i) => EARLY_STATUSES.has(i.status) && i.status !== 'CANCELLED',
  );

  const handleReject = async () => {
    setRejecting(true);
    setError(null);
    try {
      const res = await vendorRejectOrder(order.order_number, rejectReason.trim() || 'Refusée par le vendeur');
      setNotice(
        res.mode === 'full'
          ? 'Commande refusée. L’acheteur est remboursé automatiquement.'
          : 'Vos articles ont été retirés. Un litige a été ouvert pour le remboursement partiel.',
      );
      setRejectOpen(false);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de refuser cette commande.'));
    } finally {
      setRejecting(false);
    }
  };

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

        <div className="p-5 border-t border-[#eee] space-y-3">
          {notice && (
            <p className="text-sm text-[#127a55] bg-[#1baf7a]/10 border border-[#1baf7a]/30 rounded-[3px] px-3 py-2">
              {notice}
            </p>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm text-body">Votre total</span>
            <span className="text-lg font-semibold text-foreground">
              {Number(order.vendor_total).toLocaleString('fr-FR')} FCFA
            </span>
          </div>

          {canReject && !notice && (
            rejectOpen ? (
              <div className="rounded-[5px] border border-discount/30 bg-discount/5 p-3">
                <input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Motif du refus (facultatif)"
                  className="mb-2 h-9 w-full rounded-md border border-[#e0e0e0] px-2.5 text-sm outline-none focus:border-discount"
                />
                <div className="flex gap-2">
                  <button
                    type="button" onClick={handleReject} disabled={rejecting}
                    className="rounded-full bg-discount px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {rejecting ? 'Envoi…' : 'Confirmer le refus'}
                  </button>
                  <button
                    type="button" onClick={() => setRejectOpen(false)}
                    className="rounded-full px-3 py-2 text-xs text-body hover:text-foreground"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button" onClick={() => setRejectOpen(true)}
                className="text-sm font-semibold text-discount hover:underline"
              >
                Refuser la commande
              </button>
            )
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default OrderDetailSheet;
