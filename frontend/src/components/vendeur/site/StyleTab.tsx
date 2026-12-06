'use client';
// Onglet Style : thème, couleur de la marque, polices.

import type { StorefrontDocument } from '@/src/lib/storefront/types';

export default function StyleTab({ document }: { document: StorefrontDocument; onChange: (document: StorefrontDocument) => void }) {
  return <p className="text-sm text-cockpit-on-surface-variant">Thème actuel : {document.theme}</p>;
}
