import type { VendorOrder } from '@/src/lib/api';

type OrderLike = Pick<
  VendorOrder,
  'channel' | 'payment_method' | 'payment_method_display' | 'shipping_city' | 'shipping_quartier' | 'shipping_address'
>;

// Une vente en caisse (channel POS) est encaissée au comptoir : le backend
// réutilise PaymentMethod.CASH, dont le libellé « Espèces à la livraison »
// n'a de sens que pour une commande en ligne. On corrige l'affichage ici.
export function paymentMethodLabel(order: OrderLike): string {
  if (order.channel === 'POS' && order.payment_method === 'CASH') return 'Espèces';
  return order.payment_method_display;
}

// Pour une vente en caisse, shipping_city contient le nom de la boutique
// (pas une adresse de livraison) : on affiche « Retrait en boutique ».
export function shippingLabel(order: OrderLike): string {
  if (order.channel === 'POS') return 'Retrait en boutique';
  return `${order.shipping_quartier ? `${order.shipping_quartier}, ` : ''}${order.shipping_city}`;
}

export function shippingFullAddress(order: OrderLike): string {
  if (order.channel === 'POS') return 'Retrait en boutique';
  return [order.shipping_quartier, order.shipping_address, order.shipping_city].filter(Boolean).join(', ');
}
