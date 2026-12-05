'use client';

import { useCallback, useMemo, useState } from 'react';
import Image from 'next/image';
import debounce from 'lodash/debounce';
import {
  ArrowLeft, Barcode, Pause, Minus, Plus, Receipt, RotateCcw, Search, ShoppingBag, Trash2, X,
} from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorProducts, useVendorProductCategories } from '@/src/hooks/useVendorProducts';
import { useVendorSalesSummary } from '@/src/hooks/useVendorOrders';
import { useHardwareScanner } from '@/src/hooks/useHardwareScanner';
import { apiClient, ApiError } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { hasRealImage } from '@/src/lib/utils';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { Skeleton } from '@/src/components/ui/skeleton';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import PlanLockedBanner from '@/src/components/vendeur/PlanLockedBanner';
import BarcodeScannerModal from '@/src/components/vendeur/BarcodeScannerModal';
import ClientPicker from '@/src/components/vendeur/ClientPicker';
import type { InvoiceClient } from '@/src/hooks/useInvoicing';
import type { Product, ProductVariant, VendorOrder, PosPaymentMethod } from '@/src/lib/api';

interface TicketLine {
  key: string;
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  image: string | null;
  unitPrice: number;
  quantity: number;
  stock: number;
  // Flat FCFA off this line only — independent of the order-level Remise
  // field below (both can apply to the same sale).
  discount: number;
}

type Step = 'building' | 'payment' | 'success';

const QUICK_CASH = [500, 1000, 5000, 10000];

const formatFCFA = (n: number) => `${n.toLocaleString('fr-FR')} FCFA`;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const PAYMENT_METHOD_OPTIONS: { value: PosPaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Espèces' },
  { value: 'WAVE', label: 'Wave' },
  { value: 'ORANGE_MONEY', label: 'Orange Money' },
];

const variantLabelOf = (v: ProductVariant) => [v.size, v.color].filter(Boolean).join(' - ');

interface TicketLinesProps {
  ticket: TicketLine[];
  onUpdateQuantity: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onUpdateDiscount?: (key: string, discount: number) => void;
}

const TicketLines = ({ ticket, onUpdateQuantity, onRemove, onUpdateDiscount }: TicketLinesProps) => {
  const [editingKey, setEditingKey] = useState<string | null>(null);

  return (
    <div className="divide-y divide-cockpit-outline-variant/20">
      {ticket.map((l) => {
        const gross = l.unitPrice * l.quantity;
        const net = gross - l.discount;
        return (
        <div key={l.key} className="py-2.5">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="min-w-0">
              <p className="text-sm text-cockpit-on-surface truncate">
                {l.productName}
                {l.variantLabel && <span className="text-cockpit-on-surface-variant"> ({l.variantLabel})</span>}
              </p>
              <p className="text-xs text-cockpit-on-surface-variant">{formatFCFA(l.unitPrice)} × {l.quantity}</p>
            </div>
            <button
              type="button"
              onClick={() => onRemove(l.key)}
              aria-label="Retirer"
              className="shrink-0 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdateQuantity(l.key, -1)}
                className="w-6 h-6 flex items-center justify-center rounded-md bg-cockpit-surface-container hover:bg-cockpit-surface-high transition-colors"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="text-sm font-semibold w-5 text-center">{l.quantity}</span>
              <button
                type="button"
                onClick={() => onUpdateQuantity(l.key, 1)}
                disabled={l.quantity >= l.stock}
                className="w-6 h-6 flex items-center justify-center rounded-md bg-cockpit-surface-container hover:bg-cockpit-surface-high transition-colors disabled:opacity-40"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <div className="text-right">
              {l.discount > 0 && (
                <p className="text-xs text-cockpit-success font-medium">-{formatFCFA(l.discount)}</p>
              )}
              <span className="text-sm font-semibold text-cockpit-on-surface">{formatFCFA(net)}</span>
            </div>
          </div>
          {onUpdateDiscount && (
            <div className="mt-1.5">
              {editingKey === l.key ? (
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max={gross}
                  autoFocus
                  value={l.discount || ''}
                  onChange={(e) => onUpdateDiscount(l.key, Number(e.target.value) || 0)}
                  onBlur={() => setEditingKey(null)}
                  placeholder="Remise sur cet article (FCFA)"
                  className={`${cockpitInputClass} h-8 text-xs`}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingKey(l.key)}
                  className="text-xs font-semibold text-cockpit-primary-container hover:underline"
                >
                  {l.discount > 0 ? 'Modifier la remise' : '+ Remise sur cet article'}
                </button>
              )}
            </div>
          )}
        </div>
        );
      })}
    </div>
  );
};

const CaissePage = () => {
  const { vendor } = useVendor();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('');
  const { products, isLoading } = useVendorProducts({ search, isActive: true, category: category || undefined });
  const { categories } = useVendorProductCategories(true);
  const today = new Date().toISOString().slice(0, 10);
  const { total: todaySales } = useVendorSalesSummary({ channel: 'POS', startDate: today, endDate: today });

  const [ticket, setTicket] = useState<TicketLine[]>([]);
  const [heldTickets, setHeldTickets] = useState<{ id: string; ticket: TicketLine[]; heldAt: string }[]>([]);
  const [variantPickerProduct, setVariantPickerProduct] = useState<Product | null>(null);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [showHeldModal, setShowHeldModal] = useState(false);
  const [step, setStep] = useState<Step>('building');
  const [selectedClient, setSelectedClient] = useState<InvoiceClient | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [editingDiscount, setEditingDiscount] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [lastOrder, setLastOrder] = useState<VendorOrder | null>(null);
  const [sendingReceipt, setSendingReceipt] = useState(false);
  const [receiptSentMsg, setReceiptSentMsg] = useState<string | null>(null);
  const [scanningBarcode, setScanningBarcode] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const debouncedSetSearch = useMemo(() => debounce((v: string) => setSearch(v), 300), []);
  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearchInput(e.target.value);
      debouncedSetSearch(e.target.value);
    },
    [debouncedSetSearch]
  );

  // Gross is shown in the line list; subtotal is what the order-level
  // Remise applies against — i.e. AFTER each line's own discount, matching
  // the backend (order.subtotal = sum of each item's already-net line_total).
  const lineDiscountsTotal = ticket.reduce((sum, l) => sum + l.discount, 0);
  const subtotal = ticket.reduce((sum, l) => sum + (l.unitPrice * l.quantity - l.discount), 0);
  const discountNum = Math.max(0, Math.min(Number(discountInput) || 0, subtotal));
  const total = subtotal - discountNum;
  const cashReceivedNum = Number(cashReceived) || 0;
  const change = cashReceivedNum - total;

  const addVariant = (product: Product, variant: ProductVariant) => {
    const key = variant.pkId;
    setTicket((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        if (existing.quantity >= existing.stock) return prev;
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      if (variant.stock < 1) return prev;
      const price = variant.promo_price ?? variant.price;
      return [
        ...prev,
        {
          key,
          productId: product.pkId,
          variantId: variant.pkId,
          productName: product.name,
          variantLabel: variantLabelOf(variant),
          image: hasRealImage(variant.image) ? variant.image : product.image,
          unitPrice: price,
          quantity: 1,
          stock: variant.stock,
          discount: 0,
        },
      ];
    });
    setVariantPickerProduct(null);
  };

  const updateLineDiscount = (key: string, discount: number) => {
    setTicket((prev) => prev.map((l) => {
      if (l.key !== key) return l;
      const max = l.unitPrice * l.quantity;
      return { ...l, discount: Math.max(0, Math.min(discount, max)) };
    }));
  };

  const handleTapProduct = (product: Product) => {
    const variants = product.variants ?? [];
    if (variants.length === 0) return;
    if (variants.length === 1) {
      addVariant(product, variants[0]);
      return;
    }
    setVariantPickerProduct(product);
  };

  const handleBarcodeScanned = async (rawCode: string) => {
    setScanningBarcode(false);
    setScanError(null);
    const code = rawCode.trim();
    if (!code) {
      // A misread (camera decoded noise, or a non-product barcode like a
      // loyalty card) can come back empty or garbled — treat it the same as
      // "not found" rather than surfacing a raw validation error.
      setScanError('Code-barres illisible. Réessayez.');
      return;
    }
    try {
      const product = await apiClient.get<Product>(`/products/lookup_barcode/?barcode=${encodeURIComponent(code)}`);
      const variants = product.variants ?? [];
      const matched = variants.find((v) => v.barcode?.toLowerCase() === code.toLowerCase());
      if (!matched) {
        handleTapProduct(product);
        return;
      }
      if (!matched.is_active) {
        setScanError(`« ${product.name} » n'est plus en vente.`);
        return;
      }
      if (matched.stock < 1) {
        setScanError(`« ${product.name} » est en rupture de stock.`);
        return;
      }
      const alreadyInTicket = ticket.find((l) => l.key === matched.pkId);
      if (alreadyInTicket && alreadyInTicket.quantity >= matched.stock) {
        setScanError(`Stock maximum atteint pour « ${product.name} » (${matched.stock} en stock).`);
        return;
      }
      addVariant(product, matched);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setScanError(`Aucun produit avec le code-barres ${code}.`);
      } else {
        setScanError(extractErrorMessage(err, 'Impossible de rechercher ce code-barres.'));
      }
    }
  };

  // A hardware scanner (USB/Bluetooth) needs nothing clicked first — this is
  // what actually makes "just scan, no touching" work, same as a real till.
  // Only live while actively building the ticket: once on the payment or
  // success screen there's nothing left to scan into.
  useHardwareScanner(handleBarcodeScanned, step === 'building');

  const updateQuantity = (key: string, delta: number) => {
    setTicket((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const next = l.quantity + delta;
        if (next < 1 || next > l.stock) return l;
        return { ...l, quantity: next };
      })
    );
  };

  const removeLine = (key: string) => setTicket((prev) => prev.filter((l) => l.key !== key));

  const resetTicket = () => {
    setTicket([]);
    setStep('building');
    setSelectedClient(null);
    setPaymentMethod('CASH');
    setCashReceived('');
    setDiscountInput('');
    setEditingDiscount(false);
    setLastOrder(null);
    setError(null);
    setWarnings([]);
    setReceiptSentMsg(null);
  };

  const holdCurrentTicket = () => {
    if (ticket.length === 0) return;
    setHeldTickets((prev) => [
      ...prev,
      { id: `held-${Date.now()}`, ticket, heldAt: new Date().toISOString() },
    ]);
    resetTicket();
  };

  const resumeHeldTicket = (id: string) => {
    const held = heldTickets.find((h) => h.id === id);
    if (!held) return;
    setTicket(held.ticket);
    setHeldTickets((prev) => prev.filter((h) => h.id !== id));
    setShowHeldModal(false);
  };

  const discardHeldTicket = (id: string) => {
    setHeldTickets((prev) => prev.filter((h) => h.id !== id));
  };

  const clearCurrentTicket = () => {
    if (ticket.length === 0) return;
    if (!confirm('Vider le ticket en cours ?')) return;
    setTicket([]);
  };

  const handleConfirmSale = async () => {
    if (!vendor || ticket.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const order = await apiClient.post<VendorOrder & { warnings?: string[] }>('/orders/pos_sale/', {
        vendor: vendor.id,
        customer_name: selectedClient?.name || undefined,
        customer_phone: selectedClient?.phone || undefined,
        payment_method: paymentMethod,
        discount: discountNum || undefined,
        items: ticket.map((l) => ({
          product_id: l.productId,
          variant_id: l.variantId,
          quantity: l.quantity,
          price: l.unitPrice,
          discount: l.discount || undefined,
        })),
      });
      setLastOrder(order);
      setWarnings(order.warnings ?? []);
      setStep('success');
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'enregistrer la vente."));
    } finally {
      setSubmitting(false);
    }
  };

  // A global `@media print` rule hiding everything but the receipt turned
  // out not to survive this project's CSS build pipeline (verified: the
  // rule never made it into the compiled stylesheet at all), so instead of
  // fighting that, the receipt is printed from its own isolated window —
  // nothing else on the page exists there to accidentally print.
  const handlePrintReceipt = () => {
    if (!lastOrder || !vendor) return;
    const itemsHtml = lastOrder.items
      .map(
        (item) => `
        <div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #eee;font-size:12px;">
          <span>${item.quantity} × ${escapeHtml(item.product_name)}${item.variant_details ? ` (${escapeHtml(item.variant_details)})` : ''}</span>
          <span style="font-weight:600;white-space:nowrap;">${formatFCFA(Number(item.line_total))}</span>
        </div>`
      )
      .join('');

    const logoHtml = vendor.logo
      ? `<img src="${escapeHtml(vendor.logo)}" alt="" style="display:block;width:56px;height:56px;border-radius:50%;object-fit:cover;margin:0 auto 8px;" />`
      : '';
    const shopDetailLines = [vendor.legal_address, vendor.phone ? `Tél : ${vendor.phone}` : '']
      .filter(Boolean)
      .map((line) => `<p class="shop-detail">${escapeHtml(line as string)}</p>`)
      .join('');
    const customerHtml = lastOrder.customer_name || lastOrder.customer_phone
      ? `<p class="order-number">Client : ${escapeHtml([lastOrder.customer_name, lastOrder.customer_phone].filter(Boolean).join(' · '))}</p>`
      : '';

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Reçu ${escapeHtml(lastOrder.order_number)}</title>
<style>
  @page { margin: 4mm; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; width: 76mm; margin: 0; padding: 4mm; color: #171717; }
  h1 { font-size: 14px; text-align: center; margin: 0 0 2px; }
  .shop-detail { text-align: center; font-size: 10px; color: #666; margin: 0; }
  .meta { text-align: center; font-size: 10px; color: #666; margin: 10px 0 12px; border-top: 1px dashed #ccc; padding-top: 8px; }
  .order-number { font-size: 11px; color: #666; margin: 0 0 8px; }
  .total { display: flex; justify-content: space-between; padding-top: 8px; border-top: 1px solid #171717; font-weight: 700; font-size: 13px; margin-top: 8px; }
  .thanks { text-align: center; font-size: 10px; color: #666; margin-top: 16px; }
</style>
</head>
<body>
  ${logoHtml}
  <h1>${escapeHtml(vendor.name)}</h1>
  ${shopDetailLines}
  <p class="meta">${new Date(lastOrder.created_at).toLocaleString('fr-FR')}</p>
  <p class="order-number">Commande ${escapeHtml(lastOrder.order_number)}</p>
  ${customerHtml}
  ${itemsHtml}
  <div class="total"><span>Total</span><span>${formatFCFA(Number(lastOrder.vendor_total))}</span></div>
  <p class="thanks">Merci de votre achat !</p>
</body>
</html>`;

    const printWindow = window.open('', '_blank', 'width=380,height=600');
    if (!printWindow) return;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
  };

  const handleSendReceiptWhatsApp = async () => {
    if (!lastOrder || !vendor) return;
    setSendingReceipt(true);
    setReceiptSentMsg(null);
    try {
      const res = await apiClient.post<{ sent: boolean }>(`/orders/${lastOrder.order_number}/send_receipt/`, {
        vendor: vendor.id,
      });
      setReceiptSentMsg(res.sent ? 'Reçu envoyé par WhatsApp ✓' : "Échec de l'envoi — vérifiez le numéro du client");
    } catch (err) {
      setReceiptSentMsg(extractErrorMessage(err, "Échec de l'envoi du reçu"));
    } finally {
      setSendingReceipt(false);
    }
  };

  if (!vendor?.my_permissions?.pos) return <NoSectionAccess />;
  if (!vendor.plan_features.pos) return <PlanLockedBanner feature="pos" />;

  if (step === 'payment') {
    return (
      <div className="max-w-lg mx-auto font-cockpit-body">
        <button
          type="button"
          onClick={() => setStep('building')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour au ticket
        </button>
        <h1 className="font-cockpit-display text-xl font-bold text-cockpit-on-surface mb-4">Paiement</h1>

        {error && (
          <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="border border-cockpit-outline-variant/40 rounded-xl divide-y divide-cockpit-outline-variant/20 mb-4">
          {ticket.map((l) => (
            <div key={l.key} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <span className="text-cockpit-on-surface truncate">
                {l.quantity} × {l.productName}
                {l.variantLabel && <span className="text-cockpit-on-surface-variant"> ({l.variantLabel})</span>}
                {l.discount > 0 && <span className="text-cockpit-success text-xs"> (-{formatFCFA(l.discount)})</span>}
              </span>
              <span className="shrink-0 font-medium text-cockpit-on-surface">{formatFCFA(l.unitPrice * l.quantity - l.discount)}</span>
            </div>
          ))}
        </div>

        <div className="px-1 mb-6 space-y-1.5">
          {lineDiscountsTotal > 0 && (
            <div className="flex items-center justify-between text-sm text-cockpit-on-surface-variant">
              <span>Remises par article</span>
              <span className="text-cockpit-success font-medium">-{formatFCFA(lineDiscountsTotal)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-sm text-cockpit-on-surface-variant">
            <span>Sous-total ({ticket.length} article{ticket.length > 1 ? 's' : ''})</span>
            <span>{formatFCFA(subtotal)}</span>
          </div>
          <div className="flex items-center justify-between text-sm text-cockpit-on-surface-variant">
            <span className="flex items-center gap-1.5">
              Remise globale
              <button
                type="button"
                onClick={() => setEditingDiscount((v) => !v)}
                className="text-cockpit-primary-container hover:underline text-xs font-semibold"
              >
                (Modifier)
              </button>
            </span>
            <span className={discountNum > 0 ? 'text-cockpit-success font-medium' : undefined}>
              {discountNum > 0 ? `-${formatFCFA(discountNum)}` : formatFCFA(0)}
            </span>
          </div>
          {editingDiscount && (
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max={subtotal}
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
              placeholder="Montant de la remise (FCFA)"
              className={`${cockpitInputClass} text-sm`}
            />
          )}
          <div className="flex items-center justify-between pt-2 mt-1 border-t border-cockpit-outline-variant/30">
            <span className="text-base font-semibold text-cockpit-on-surface">Total net à payer</span>
            <span className="text-2xl font-bold text-cockpit-on-surface">{formatFCFA(total)}</span>
          </div>
        </div>

        <label className={cockpitLabelClass}>Mode de paiement</label>
        <div className="flex gap-2 mb-4">
          {PAYMENT_METHOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPaymentMethod(opt.value)}
              className={`flex-1 px-3 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                paymentMethod === opt.value ? 'bg-cockpit-primary-container text-white border-cockpit-primary-container' : 'border-cockpit-outline-variant/40 text-cockpit-on-surface hover:border-cockpit-primary-container'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {paymentMethod === 'CASH' && (
          <>
            <label className={cockpitLabelClass}>Montant reçu (espèces)</label>
            <div className="flex flex-wrap gap-2 mb-2.5">
              <button
                type="button"
                onClick={() => setCashReceived(String(total))}
                className="px-3 py-1.5 text-sm font-semibold rounded-lg border border-cockpit-primary-container text-cockpit-primary-container hover:bg-cockpit-primary-container hover:text-cockpit-on-primary transition-colors"
              >
                Montant exact
              </button>
              {QUICK_CASH.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setCashReceived(String(cashReceivedNum + amount))}
                  className="px-3 py-1.5 text-sm font-semibold rounded-lg border border-cockpit-outline-variant/40 text-cockpit-on-surface hover:border-cockpit-primary-container transition-colors"
                >
                  +{amount.toLocaleString('fr-FR')}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCashReceived('')}
                aria-label="Effacer"
                className="px-2.5 py-1.5 text-sm rounded-lg border border-cockpit-outline-variant/40 text-cockpit-on-surface-variant hover:text-cockpit-error hover:border-cockpit-error transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="number"
              inputMode="numeric"
              value={cashReceived}
              onChange={(e) => setCashReceived(e.target.value)}
              placeholder="0"
              className={`${cockpitInputClass} mb-4 text-lg font-semibold`}
            />

            {cashReceivedNum > 0 && (
              <div className={`flex items-center justify-between px-3 py-2.5 rounded-lg mb-4 ${change >= 0 ? 'bg-cockpit-success-container' : 'bg-cockpit-error-container'}`}>
                <span className={`text-sm font-medium ${change >= 0 ? 'text-cockpit-success' : 'text-cockpit-error'}`}>
                  {change >= 0 ? 'Monnaie à rendre' : 'Montant insuffisant'}
                </span>
                <span className={`text-base font-bold ${change >= 0 ? 'text-cockpit-success' : 'text-cockpit-error'}`}>
                  {formatFCFA(Math.abs(change))}
                </span>
              </div>
            )}
          </>
        )}

        <div className="mb-6">
          <label className={cockpitLabelClass}>Client (optionnel)</label>
          {vendor && (
            <ClientPicker vendorId={vendor.id} selected={selectedClient} onSelect={setSelectedClient} />
          )}
        </div>

        <button
          type="button"
          onClick={handleConfirmSale}
          disabled={submitting || (paymentMethod === 'CASH' && cashReceivedNum < total)}
          className="w-full bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-base font-semibold py-3.5 rounded-xl disabled:opacity-50"
        >
          {submitting ? 'Enregistrement...' : 'Confirmer la vente'}
        </button>
      </div>
    );
  }

  if (step === 'success' && lastOrder) {
    return (
      <div className="max-w-lg mx-auto font-cockpit-body">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-full bg-cockpit-success-container flex items-center justify-center mx-auto mb-3">
            <span className="text-2xl text-cockpit-success">✓</span>
          </div>
          <h1 className="font-cockpit-display text-xl font-bold text-cockpit-on-surface">Vente enregistrée</h1>
          <p className="text-sm text-cockpit-on-surface-variant">Commande {lastOrder.order_number}</p>
        </div>

        {warnings.length > 0 && (
          <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
            {warnings.join(' · ')}
          </p>
        )}

        <div className="border border-cockpit-outline-variant/40 rounded-xl p-5 mb-6">
          <p className="text-center font-bold text-cockpit-on-surface mb-1">{vendor.name}</p>
          <p className="text-center text-xs text-cockpit-on-surface-variant mb-4">
            {new Date(lastOrder.created_at).toLocaleString('fr-FR')}
          </p>
          <p className="text-xs text-cockpit-on-surface-variant mb-3">Commande {lastOrder.order_number}</p>
          <div className="divide-y divide-cockpit-outline-variant/20 mb-3">
            {lastOrder.items.map((item) => (
              <div key={item.pkId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="text-cockpit-on-surface">
                  {item.quantity} × {item.product_name}
                  {item.variant_details && <span className="text-cockpit-on-surface-variant"> ({item.variant_details})</span>}
                </span>
                <span className="shrink-0 font-medium text-cockpit-on-surface">{formatFCFA(Number(item.line_total))}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-cockpit-outline-variant/40">
            <span className="font-semibold text-cockpit-on-surface">Total</span>
            <span className="font-bold text-cockpit-on-surface">{formatFCFA(Number(lastOrder.vendor_total))}</span>
          </div>
          <p className="text-center text-xs text-cockpit-on-surface-variant mt-4">Merci de votre achat !</p>
        </div>

        {receiptSentMsg && (
          <p className="mb-3 text-sm text-center text-cockpit-on-surface-variant">{receiptSentMsg}</p>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={handlePrintReceipt}
            className="flex-1 border border-cockpit-outline-variant/40 hover:border-cockpit-primary-container transition-colors text-cockpit-on-surface text-sm font-semibold py-3 rounded-xl"
          >
            Imprimer le reçu
          </button>
          <button
            type="button"
            onClick={handleSendReceiptWhatsApp}
            disabled={!lastOrder.customer_phone || sendingReceipt}
            title={!lastOrder.customer_phone ? "Aucun numéro client enregistré pour cette vente" : undefined}
            className="flex-1 border border-cockpit-outline-variant/40 hover:border-cockpit-primary-container transition-colors text-cockpit-on-surface text-sm font-semibold py-3 rounded-xl disabled:opacity-50 disabled:hover:border-cockpit-outline-variant/40"
          >
            {sendingReceipt ? 'Envoi...' : 'Envoyer par WhatsApp'}
          </button>
          <button
            type="button"
            onClick={resetTicket}
            className="flex-1 bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold py-3 rounded-xl"
          >
            Nouvelle vente
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="font-cockpit-body">
      {/* Desktop header */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-4 mb-6 border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest rounded-xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-cockpit-primary-fixed flex items-center justify-center text-cockpit-primary-container shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <p className="font-cockpit-display text-lg font-bold text-cockpit-on-surface flex items-center gap-2">
              Terminal POS #01
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-cockpit-success">
                <span className="w-1.5 h-1.5 rounded-full bg-cockpit-success animate-pulse" />
                Session ouverte
              </span>
            </p>
            <p className="text-xs text-cockpit-on-surface-variant">Vendeur : <span className="font-semibold text-cockpit-on-surface">{vendor.name}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-4 px-4 py-2 rounded-lg bg-cockpit-surface-container">
          <div>
            <p className="text-[10px] font-bold uppercase text-cockpit-on-surface-variant/70">Ventes du jour</p>
            <p className="text-lg font-bold text-cockpit-on-surface">{formatFCFA(todaySales.revenue)}</p>
          </div>
          <div className="h-8 w-px bg-cockpit-outline-variant/40" />
          <div>
            <p className="text-[10px] font-bold uppercase text-cockpit-on-surface-variant/70">Transactions</p>
            <p className="text-lg font-bold text-cockpit-on-surface">{todaySales.count} ticket{todaySales.count > 1 ? 's' : ''}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHeldModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cockpit-surface-container hover:bg-cockpit-surface-high text-cockpit-on-surface text-sm font-semibold transition-colors"
          >
            <Pause className="w-4 h-4" />
            En attente {heldTickets.length > 0 ? `(${heldTickets.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => { if (ticket.length === 0 || confirm('Vider le ticket en cours et démarrer un nouveau ticket ?')) resetTicket(); }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cockpit-surface-container hover:bg-cockpit-surface-high text-cockpit-on-surface text-sm font-semibold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Nouveau ticket
          </button>
        </div>
      </div>

      {/* Mobile header: compact session strip + held-tickets access */}
      <div className="md:hidden mb-4 space-y-2">
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-cockpit-surface-lowest border border-cockpit-outline-variant/30">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-cockpit-primary-fixed flex items-center justify-center text-cockpit-primary-container shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-cockpit-on-surface truncate">Terminal POS #01</p>
              <p className="text-[11px] text-cockpit-on-surface-variant truncate">{vendor.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHeldModal(true)}
              aria-label="Tickets en attente"
              className="relative p-2 rounded-lg bg-cockpit-surface-container text-cockpit-on-surface-variant"
            >
              <Pause className="w-4 h-4" />
              {heldTickets.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-cockpit-primary-container text-white text-[9px] font-bold flex items-center justify-center">
                  {heldTickets.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => { if (ticket.length === 0 || confirm('Vider le ticket en cours et démarrer un nouveau ticket ?')) resetTicket(); }}
              aria-label="Nouveau ticket"
              className="p-2 rounded-lg bg-cockpit-surface-container text-cockpit-on-surface-variant"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-cockpit-primary-fixed/30">
          <span className="w-1.5 h-1.5 rounded-full bg-cockpit-primary-container shrink-0" />
          <p className="text-xs text-cockpit-on-surface truncate">
            Ventes comptoir aujourd&apos;hui : <span className="font-bold">{formatFCFA(todaySales.revenue)}</span>
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-[1fr_360px] gap-6 pb-20 md:pb-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-3">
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
            <button
              type="button"
              onClick={() => { setScanError(null); setScanningBarcode(true); }}
              aria-label="Scanner un code-barres"
              className="shrink-0 h-10 w-10 flex items-center justify-center rounded-xl border border-cockpit-outline-variant/40 text-cockpit-on-surface-variant hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors"
            >
              <Barcode className="w-5 h-5" />
            </button>
          </div>
          {scanError && <p className="-mt-2 mb-3 text-xs text-cockpit-error">{scanError}</p>}
          {!scanError && (
            <p className="-mt-2 mb-3 text-xs text-cockpit-on-surface-variant">
              Douchette branchée ? Scannez directement, aucun clic nécessaire — le bouton ci-dessus sert à scanner avec l&apos;appareil photo.
            </p>
          )}

          {categories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-4 -mx-0.5 px-0.5">
              <button
                type="button"
                onClick={() => setCategory('')}
                className={`shrink-0 px-3 py-1.5 text-sm font-medium rounded-full border transition-colors ${
                  category === '' ? 'bg-cockpit-primary-container text-white border-cockpit-primary-container' : 'border-cockpit-outline-variant/40 text-cockpit-on-surface hover:border-cockpit-primary-container'
                }`}
              >
                Tous
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.pkId}
                  type="button"
                  onClick={() => setCategory(cat.slug)}
                  className={`shrink-0 px-3 py-1.5 text-sm font-medium rounded-full border transition-colors whitespace-nowrap ${
                    category === cat.slug ? 'bg-cockpit-primary-container text-white border-cockpit-primary-container' : 'border-cockpit-outline-variant/40 text-cockpit-on-surface hover:border-cockpit-primary-container'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="border border-cockpit-outline-variant/40 rounded-xl overflow-hidden">
                  <Skeleton className="aspect-square rounded-none" />
                  <div className="p-2 space-y-1.5">
                    <Skeleton className="h-3 w-full" />
                    <Skeleton className="h-3 w-2/3" />
                    <Skeleton className="h-3.5 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="border border-dashed border-cockpit-outline-variant/40 rounded-xl py-16 text-center">
              <ShoppingBag className="w-10 h-10 text-cockpit-on-surface-variant mx-auto mb-3" />
              <p className="text-cockpit-on-surface-variant">Aucun produit trouvé.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {products.map((product) => {
                const inTicketQty = ticket
                  .filter((l) => l.productId === product.pkId)
                  .reduce((sum, l) => sum + l.quantity, 0);
                const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
                const lowStock = totalStock > 0 && totalStock < 5;
                const outOfStock = totalStock === 0;
                return (
                  <button
                    key={product.pkId}
                    type="button"
                    onClick={() => handleTapProduct(product)}
                    disabled={outOfStock}
                    className="relative text-left border border-cockpit-outline-variant/40 rounded-xl overflow-hidden hover:border-cockpit-primary-container transition-colors disabled:opacity-50 disabled:hover:border-cockpit-outline-variant/40"
                  >
                    <div className="relative aspect-square bg-cockpit-surface-low">
                      {hasRealImage(product.image) && (
                        <Image src={product.image} alt={product.name} fill sizes="180px" className="object-cover" />
                      )}
                      <span
                        className={`absolute top-1.5 left-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          outOfStock
                            ? 'bg-cockpit-error text-white'
                            : lowStock
                              ? 'bg-cockpit-warning text-white'
                              : 'bg-cockpit-success-container text-cockpit-success'
                        }`}
                      >
                        {outOfStock ? 'Épuisé' : lowStock ? `Reste ${totalStock}` : `Stock: ${totalStock}`}
                      </span>
                      {inTicketQty > 0 && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-cockpit-primary-container text-white text-xs font-semibold flex items-center justify-center">
                          {inTicketQty}
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      {product.category?.name && (
                        <p className="text-[10px] font-bold uppercase tracking-wide text-cockpit-primary-container truncate">{product.category.name}</p>
                      )}
                      <p className="text-xs font-medium text-cockpit-on-surface line-clamp-2 min-h-8">{product.name}</p>
                      <div className="flex items-center justify-between mt-1">
                        <p className="text-sm font-semibold text-cockpit-on-surface">
                          {formatFCFA(Number(product.min_price))}
                        </p>
                        <span
                          aria-hidden
                          className="w-6 h-6 rounded-lg bg-cockpit-surface-container flex items-center justify-center text-cockpit-on-surface shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="border border-cockpit-outline-variant/40 rounded-xl p-4 h-fit md:sticky md:top-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-cockpit-primary-fixed flex items-center justify-center text-cockpit-primary-container shrink-0">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-bold text-cockpit-on-surface truncate">Client comptoir</h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={holdCurrentTicket}
                disabled={ticket.length === 0}
                title="Mettre le ticket en attente"
                className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors disabled:opacity-40"
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={clearCurrentTicket}
                disabled={ticket.length === 0}
                title="Vider le ticket"
                className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:text-cockpit-error hover:bg-cockpit-error-container transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          {ticket.length === 0 ? (
            <div className="py-8 text-center">
              <ShoppingBag className="w-8 h-8 text-cockpit-on-surface-variant/50 mx-auto mb-2" />
              <p className="text-sm text-cockpit-on-surface-variant">Le ticket de caisse est vide.</p>
              <p className="text-xs text-cockpit-on-surface-variant/70 mt-0.5">Touchez un produit pour commencer la vente.</p>
            </div>
          ) : (
            <div className="mb-4">
              <TicketLines ticket={ticket} onUpdateQuantity={updateQuantity} onRemove={removeLine} onUpdateDiscount={updateLineDiscount} />
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-cockpit-outline-variant/40 mb-4">
            <span className="text-sm font-semibold text-cockpit-on-surface">Total</span>
            <span className="text-lg font-bold text-cockpit-on-surface">{formatFCFA(total)}</span>
          </div>

          <button
            type="button"
            onClick={() => setStep('payment')}
            disabled={ticket.length === 0}
            className="hidden md:block w-full bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold py-3 rounded-xl disabled:opacity-50"
          >
            Encaisser
          </button>
        </div>
      </div>

      {ticket.length > 0 && (
        // bottom-16: sits just above the vendeur layout's own mobile bottom
        // tab bar (h-16, fixed bottom-0, z-40) — without this offset the two
        // fixed bars stack on the same spot and the tab bar (higher z-index)
        // hides this one entirely, making the ticket unreachable on mobile.
        <div className="md:hidden fixed bottom-16 left-0 right-0 z-40 bg-cockpit-surface-lowest border-t border-cockpit-outline-variant/40 p-3 shadow-[0_-2px_8px_rgba(0,0,0,0.08)]">
          <button
            type="button"
            onClick={() => setShowTicketModal(true)}
            className="w-full flex items-center justify-between bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold py-3 px-4 rounded-xl"
          >
            <span>
              {ticket.reduce((sum, l) => sum + l.quantity, 0)} article{ticket.length > 1 ? 's' : ''}
            </span>
            <span>{formatFCFA(total)}</span>
          </button>
        </div>
      )}

      {showTicketModal && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/40 flex items-end justify-center"
          onClick={() => setShowTicketModal(false)}
        >
          <div
            className="bg-cockpit-surface-lowest rounded-t-[10px] w-full max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-cockpit-outline-variant/30">
              <h3 className="text-sm font-bold text-cockpit-on-surface">Ticket</h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => { holdCurrentTicket(); setShowTicketModal(false); }}
                  disabled={ticket.length === 0}
                  title="Mettre en attente"
                  className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors disabled:opacity-40"
                >
                  <Pause className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setShowTicketModal(false)} aria-label="Fermer" className="p-1.5">
                  <X className="w-4 h-4 text-cockpit-on-surface-variant" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto px-4 flex-1">
              <TicketLines ticket={ticket} onUpdateQuantity={updateQuantity} onRemove={removeLine} onUpdateDiscount={updateLineDiscount} />
            </div>
            <div className="p-4 border-t border-cockpit-outline-variant/40">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-cockpit-on-surface">Total</span>
                <span className="text-lg font-bold text-cockpit-on-surface">{formatFCFA(total)}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowTicketModal(false);
                  setStep('payment');
                }}
                disabled={ticket.length === 0}
                className="w-full bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold py-3 rounded-xl disabled:opacity-50"
              >
                Encaisser
              </button>
            </div>
          </div>
        </div>
      )}

      {showHeldModal && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center"
          onClick={() => setShowHeldModal(false)}
        >
          <div
            className="bg-cockpit-surface-lowest rounded-t-[10px] sm:rounded-2xl w-full sm:max-w-md max-h-[80vh] overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-cockpit-on-surface">Tickets en attente</h3>
              <button type="button" onClick={() => setShowHeldModal(false)} aria-label="Fermer">
                <X className="w-4 h-4 text-cockpit-on-surface-variant" />
              </button>
            </div>
            {heldTickets.length === 0 ? (
              <p className="text-sm text-cockpit-on-surface-variant text-center py-8">Aucun ticket en attente.</p>
            ) : (
              <div className="space-y-2">
                {heldTickets.map((h) => {
                  const heldTotal = h.ticket.reduce((sum, l) => sum + (l.unitPrice * l.quantity - l.discount), 0);
                  const itemCount = h.ticket.reduce((sum, l) => sum + l.quantity, 0);
                  return (
                    <div key={h.id} className="flex items-center justify-between gap-3 border border-cockpit-outline-variant/40 rounded-xl px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-cockpit-on-surface">
                          {itemCount} article{itemCount > 1 ? 's' : ''} · {formatFCFA(heldTotal)}
                        </p>
                        <p className="text-xs text-cockpit-on-surface-variant">
                          Mis en attente à {new Date(h.heldAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => resumeHeldTicket(h.id)}
                          className="text-xs font-semibold text-cockpit-primary-container hover:underline px-2"
                        >
                          Reprendre
                        </button>
                        <button
                          type="button"
                          onClick={() => discardHeldTicket(h.id)}
                          aria-label="Supprimer"
                          className="p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {variantPickerProduct && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-end sm:items-center justify-center"
          onClick={() => setVariantPickerProduct(null)}
        >
          <div
            className="bg-cockpit-surface-lowest rounded-t-[10px] sm:rounded-2xl w-full sm:max-w-sm max-h-[80vh] overflow-y-auto p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-cockpit-on-surface">{variantPickerProduct.name}</h3>
              <button type="button" onClick={() => setVariantPickerProduct(null)} aria-label="Fermer">
                <X className="w-4 h-4 text-cockpit-on-surface-variant" />
              </button>
            </div>
            <div className="space-y-2">
              {(variantPickerProduct.variants ?? []).map((variant) => (
                <button
                  key={variant.pkId}
                  type="button"
                  onClick={() => addVariant(variantPickerProduct, variant)}
                  disabled={variant.stock < 1}
                  className="w-full flex items-center justify-between gap-3 border border-cockpit-outline-variant/40 rounded-xl px-3 py-2.5 hover:border-cockpit-primary-container transition-colors disabled:opacity-40"
                >
                  <span className="text-sm text-cockpit-on-surface">{variantLabelOf(variant) || 'Standard'}</span>
                  <span className="text-sm font-semibold text-cockpit-on-surface shrink-0">
                    {formatFCFA(variant.promo_price ?? variant.price)}
                    {variant.stock < 1 && <span className="text-xs text-cockpit-error ml-2">Épuisé</span>}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {scanningBarcode && (
        <BarcodeScannerModal
          onDetected={handleBarcodeScanned}
          onClose={() => setScanningBarcode(false)}
        />
      )}
    </div>
  );
};

export default CaissePage;
