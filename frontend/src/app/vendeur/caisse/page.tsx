'use client';

import { useCallback, useMemo, useState } from 'react';
import Image from 'next/image';
import debounce from 'lodash/debounce';
import { ArrowLeft, Minus, Plus, Search, ShoppingBag, Trash2, X } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorProducts, useVendorProductCategories } from '@/src/hooks/useVendorProducts';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { hasRealImage } from '@/src/lib/utils';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { Skeleton } from '@/src/components/ui/skeleton';
import Select from '@/src/components/ui/select';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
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
}

const TicketLines = ({ ticket, onUpdateQuantity, onRemove }: TicketLinesProps) => (
  <div className="divide-y divide-cockpit-outline-variant/20">
    {ticket.map((l) => (
      <div key={l.key} className="py-2.5">
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <p className="text-sm text-cockpit-on-surface min-w-0 truncate">
            {l.productName}
            {l.variantLabel && <span className="text-cockpit-on-surface-variant"> ({l.variantLabel})</span>}
          </p>
          <button
            type="button"
            onClick={() => onRemove(l.key)}
            aria-label="Retirer"
            className="shrink-0 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateQuantity(l.key, -1)}
              className="w-6 h-6 flex items-center justify-center rounded border border-cockpit-outline-variant/40 hover:border-cockpit-primary-container transition-colors"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-sm font-medium w-5 text-center">{l.quantity}</span>
            <button
              type="button"
              onClick={() => onUpdateQuantity(l.key, 1)}
              disabled={l.quantity >= l.stock}
              className="w-6 h-6 flex items-center justify-center rounded border border-cockpit-outline-variant/40 hover:border-cockpit-primary-container transition-colors disabled:opacity-40"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          <span className="text-sm font-semibold text-cockpit-on-surface">{formatFCFA(l.unitPrice * l.quantity)}</span>
        </div>
      </div>
    ))}
  </div>
);

const CaissePage = () => {
  const { vendor } = useVendor();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('');
  const { products, isLoading } = useVendorProducts({ search, isActive: true, category: category || undefined });
  const { categories } = useVendorProductCategories(true);

  const [ticket, setTicket] = useState<TicketLine[]>([]);
  const [variantPickerProduct, setVariantPickerProduct] = useState<Product | null>(null);
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [step, setStep] = useState<Step>('building');
  const [showCustomerFields, setShowCustomerFields] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PosPaymentMethod>('CASH');
  const [cashReceived, setCashReceived] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [lastOrder, setLastOrder] = useState<VendorOrder | null>(null);
  const [sendingReceipt, setSendingReceipt] = useState(false);
  const [receiptSentMsg, setReceiptSentMsg] = useState<string | null>(null);

  const debouncedSetSearch = useMemo(() => debounce((v: string) => setSearch(v), 300), []);
  const handleSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearchInput(e.target.value);
      debouncedSetSearch(e.target.value);
    },
    [debouncedSetSearch]
  );

  const total = ticket.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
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
        },
      ];
    });
    setVariantPickerProduct(null);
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
    setShowCustomerFields(false);
    setCustomerName('');
    setCustomerPhone('');
    setPaymentMethod('CASH');
    setCashReceived('');
    setLastOrder(null);
    setError(null);
    setWarnings([]);
    setReceiptSentMsg(null);
  };

  const handleConfirmSale = async () => {
    if (!vendor || ticket.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const order = await apiClient.post<VendorOrder & { warnings?: string[] }>('/orders/pos_sale/', {
        vendor: vendor.id,
        customer_name: customerName || undefined,
        customer_phone: customerPhone || undefined,
        payment_method: paymentMethod,
        items: ticket.map((l) => ({
          product_id: l.productId,
          variant_id: l.variantId,
          quantity: l.quantity,
          price: l.unitPrice,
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

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Reçu ${escapeHtml(lastOrder.order_number)}</title>
<style>
  @page { margin: 4mm; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; width: 76mm; margin: 0; padding: 4mm; color: #171717; }
  h1 { font-size: 14px; text-align: center; margin: 0 0 2px; }
  .meta { text-align: center; font-size: 10px; color: #666; margin: 0 0 12px; }
  .order-number { font-size: 11px; color: #666; margin: 0 0 8px; }
  .total { display: flex; justify-content: space-between; padding-top: 8px; border-top: 1px solid #171717; font-weight: 700; font-size: 13px; margin-top: 8px; }
  .thanks { text-align: center; font-size: 10px; color: #666; margin-top: 16px; }
</style>
</head>
<body>
  <h1>${escapeHtml(vendor.name)}</h1>
  <p class="meta">${new Date(lastOrder.created_at).toLocaleString('fr-FR')}</p>
  <p class="order-number">Commande ${escapeHtml(lastOrder.order_number)}</p>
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
              </span>
              <span className="shrink-0 font-medium text-cockpit-on-surface">{formatFCFA(l.unitPrice * l.quantity)}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between px-1 mb-6">
          <span className="text-base font-semibold text-cockpit-on-surface">Total à payer</span>
          <span className="text-2xl font-bold text-cockpit-on-surface">{formatFCFA(total)}</span>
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

        {!showCustomerFields ? (
          <button
            type="button"
            onClick={() => setShowCustomerFields(true)}
            className="text-sm font-semibold text-cockpit-primary-container hover:underline mb-6"
          >
            + Ajouter les infos client (optionnel)
          </button>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2 mb-6">
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Nom du client"
              className={`${cockpitInputClass} sm:flex-1`}
            />
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Téléphone"
              className={`${cockpitInputClass} sm:flex-1`}
            />
          </div>
        )}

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
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Caisse</h1>
      </div>

      <div className="grid md:grid-cols-[1fr_360px] gap-6 pb-20 md:pb-0">
        <div className="min-w-0">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cockpit-on-surface-variant" />
            <input
              type="text"
              value={searchInput}
              onChange={handleSearchChange}
              placeholder="Rechercher un produit..."
              className={`${cockpitInputClass} pl-9`}
            />
          </div>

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
                return (
                  <button
                    key={product.pkId}
                    type="button"
                    onClick={() => handleTapProduct(product)}
                    className="relative text-left border border-cockpit-outline-variant/40 rounded-xl overflow-hidden hover:border-cockpit-primary-container transition-colors"
                  >
                    <div className="relative aspect-square bg-cockpit-surface-low">
                      {hasRealImage(product.image) && (
                        <Image src={product.image} alt={product.name} fill sizes="180px" className="object-cover" />
                      )}
                      {inTicketQty > 0 && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-cockpit-primary-container text-white text-xs font-semibold flex items-center justify-center">
                          {inTicketQty}
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-medium text-cockpit-on-surface line-clamp-2 min-h-8">{product.name}</p>
                      <p className="text-sm font-semibold text-cockpit-on-surface mt-1">
                        {formatFCFA(Number(product.min_price))}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="border border-cockpit-outline-variant/40 rounded-xl p-4 h-fit md:sticky md:top-4">
          <h3 className="text-sm font-bold text-cockpit-on-surface mb-3">Ticket</h3>
          {ticket.length === 0 ? (
            <p className="text-sm text-cockpit-on-surface-variant py-6 text-center">Aucun article sélectionné.</p>
          ) : (
            <div className="mb-4">
              <TicketLines ticket={ticket} onUpdateQuantity={updateQuantity} onRemove={removeLine} />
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
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-cockpit-surface-lowest border-t border-cockpit-outline-variant/40 p-3 shadow-[0_-2px_8px_rgba(0,0,0,0.08)]">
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
          className="md:hidden fixed inset-0 z-40 bg-black/40 flex items-end justify-center"
          onClick={() => setShowTicketModal(false)}
        >
          <div
            className="bg-cockpit-surface-lowest rounded-t-[10px] w-full max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-cockpit-outline-variant/30">
              <h3 className="text-sm font-bold text-cockpit-on-surface">Ticket</h3>
              <button type="button" onClick={() => setShowTicketModal(false)} aria-label="Fermer">
                <X className="w-4 h-4 text-cockpit-on-surface-variant" />
              </button>
            </div>
            <div className="overflow-y-auto px-4 flex-1">
              <TicketLines ticket={ticket} onUpdateQuantity={updateQuantity} onRemove={removeLine} />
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
    </div>
  );
};

export default CaissePage;
