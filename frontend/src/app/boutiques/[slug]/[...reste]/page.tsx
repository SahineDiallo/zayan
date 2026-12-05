// Toute autre adresse du site d'une boutique (awa.zayan-sn.com/nimporte-quoi) :
// page introuvable (code 404), avec l'en-tête et le pied de page de la
// boutique (voir ../not-found.tsx).

import { notFound } from 'next/navigation';

export const metadata = { title: 'Page introuvable' };

export default function ShopUnknownPage() {
  notFound();
}
