'use client';
// Onglet Réglages du site : barre d'annonce, menu, pied de page.

import type { StorefrontDocument } from '@/src/lib/storefront/types';

export default function SiteSettingsTab({ document }: { document: StorefrontDocument; onChange: (document: StorefrontDocument) => void }) {
  return <p className="text-sm text-cockpit-on-surface-variant">{document.site.menu.length} liens dans le menu.</p>;
}
