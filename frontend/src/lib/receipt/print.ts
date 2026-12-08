// Impression d'un reçu dans sa propre fenêtre : rien d'autre de la page ne
// peut s'y retrouver imprimé. La fenêtre affiche une barre (masquée à
// l'impression) pour changer de format ; le choix est gardé sur l'appareil,
// puisque c'est l'appareil qui est branché à l'imprimante.

import type { VendorOrder } from '@/src/lib/api';
import type { Delivery } from '@/src/hooks/useDelivery';
import { paymentMethodLabel } from '@/src/lib/orderDisplay';
import {
  DEFAULT_RECEIPT_FORMAT, formatMoney, pageCss, parseReceiptFormat, receiptHtml, saleSummary,
  type Receipt, type ReceiptFormat, type ReceiptLine,
} from '@/src/lib/receipt/receipt';

const STORAGE_KEY = 'zayan.receipt.format';
const MM_PER_PX = 25.4 / 96;

function savedFormat(): ReceiptFormat {
  try {
    return parseReceiptFormat(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_RECEIPT_FORMAT;
  }
}

function saveFormat(format: ReceiptFormat) {
  try {
    window.localStorage.setItem(STORAGE_KEY, format);
  } catch {
    // Stockage refusé (navigation privée) : le format vaut pour cette fois.
  }
}

export function printReceipt(receipt: Receipt): void {
  const win = window.open('', '_blank', 'width=440,height=720');
  if (!win) return;

  const render = (format: ReceiptFormat, autoPrint: boolean) => {
    win.document.open();
    win.document.write(receiptHtml(receipt, format));
    win.document.close();

    const ready = () => {
      const doc = win.document;
      // Sur un rouleau, une seule page à la longueur exacte du reçu : pas de
      // ticket coupé en deux ni de papier blanc déroulé après le total.
      const paper = doc.querySelector<HTMLElement>('.receipt');
      const page = doc.getElementById('page');
      if (paper && page) page.textContent = pageCss(format, paper.offsetHeight * MM_PER_PX + 2);

      doc.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((button) => {
        button.addEventListener('click', () => {
          const next = parseReceiptFormat(button.dataset.format);
          saveFormat(next);
          render(next, false);
        });
      });
      doc.querySelector('[data-action="print"]')?.addEventListener('click', () => {
        win.focus();
        win.print();
      });
      if (autoPrint) {
        win.focus();
        win.print();
      }
    };
    // document.open() efface les écouteurs de la fenêtre : on les remet à
    // chaque rendu.
    if (win.document.readyState === 'complete') ready();
    else win.addEventListener('load', ready, { once: true });
  };

  render(savedFormat(), true);
}

export type ReceiptShop = { name: string; logo?: string | null; legal_address?: string | null; phone?: string | null };

export function orderLines(order: VendorOrder): ReceiptLine[] {
  return order.items.map((item) => ({
    name: item.product_name,
    variant: item.variant_details || undefined,
    quantity: item.quantity,
    unitPrice: Number(item.unit_price),
    discount: Number(item.discount_amount) || 0,
    total: Number(item.line_total),
  }));
}

/** Reçu d'une vente (caisse ou commande en ligne). */
export function orderReceipt(order: VendorOrder, shop: ReceiptShop): Receipt {
  const lines = orderLines(order);
  return {
    title: 'Reçu de vente',
    shop: { name: shop.name, logo: shop.logo, address: shop.legal_address, phone: shop.phone },
    date: order.created_at,
    reference: order.order_number,
    details: [
      ['Client', order.customer_name],
      ['Téléphone', order.customer_phone],
      ...(order.channel === 'POS' ? [] : [['Canal', order.channel_display] as [string, string]]),
      ['Paiement', paymentMethodLabel(order)],
    ],
    lines,
    summary: saleSummary(lines, Number(order.vendor_total)),
    thanks: 'Merci de votre achat !',
  };
}

/** Reçu remis avec une livraison : ce que le livreur doit encaisser. */
export function deliveryReceipt(d: Delivery, shop: ReceiptShop): Receipt {
  const paid = d.order.payment_status === 'PAID';
  const driver = d.driver ? `${d.driver.name} (n° ${d.driver.pkId.slice(0, 8).toUpperCase()})` : '';
  return {
    title: 'Reçu de livraison',
    shop: { name: shop.name, logo: shop.logo, address: shop.legal_address, phone: shop.phone },
    date: d.order.created_at,
    reference: d.order.order_number,
    details: [
      ['Client', d.order.customer_name],
      ['Téléphone', d.order.customer_phone],
      ['Quartier', d.quartier || d.order.shipping_quartier],
      ['Adresse', [d.order.shipping_address, d.order.shipping_city].filter(Boolean).join(', ')],
      ['Livreur', driver],
    ],
    lines: d.vendor_items.map((item) => ({
      name: item.name,
      variant: item.variant || undefined,
      quantity: item.quantity,
      unitPrice: Number(item.unit_price),
      discount: 0,
      total: Number(item.line_total),
    })),
    summary: [
      { label: 'Produits', value: paid ? 'Payé' : formatMoney(Number(d.vendor_total)) },
      { label: 'À encaisser à la livraison', value: formatMoney(Number(d.cod_amount)), strong: true },
    ],
    note: paid ? 'Produits déjà réglés par Wave : encaisser seulement la livraison.' : undefined,
    thanks: 'Merci de votre achat !',
  };
}
