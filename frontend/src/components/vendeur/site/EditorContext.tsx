'use client';
// Ce que les formulaires de l'éditeur partagent : la boutique, ses
// produits, catégories, gammes et images, et le contrôle des limites de
// l'offre comptées sur tout le document (R1).

import { createContext, useContext, type ReactNode } from 'react';
import type { VendorGamme } from '@/src/hooks/useGammes';
import { usePlans, type Plan } from '@/src/hooks/usePlans';
import type { Vendor } from '@/src/hooks/useVendor';
import type { Category, Product } from '@/src/lib/api';
import { openPlanPrompt, requiredPlan } from '@/src/lib/planLimits';
import type { StorefrontDocument } from '@/src/lib/storefront/types';

export type DocumentLimitKey = 'banners' | 'testimonials' | 'featured_products';

type EditorData = {
  vendor: Vendor;
  document: StorefrontDocument;
  products: Product[];
  categories: Category[];
  gammes: VendorGamme[];
};

const EditorContext = createContext<EditorData | null>(null);

export function EditorProvider({ value, children }: { value: EditorData; children: ReactNode }) {
  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor(): EditorData {
  const data = useContext(EditorContext);
  if (!data) throw new Error('useEditor hors de SiteEditor');
  return data;
}

/** Éléments déjà comptés pour une limite, dans tout le document (sections masquées comprises). */
export function documentUsage(document: StorefrontDocument, key: DocumentLimitKey): number {
  return document.sections.reduce((total, section) => {
    if (key === 'banners' && section.type === 'hero') return total + section.settings.slides.length;
    if (key === 'testimonials' && section.type === 'testimonials') return total + section.settings.items.length;
    if (key === 'featured_products' && section.type === 'products') return total + section.settings.products.length;
    return total;
  }, 0);
}

const NOUNS: Record<DocumentLimitKey, { plural: string; singular: string; zero: string }> = {
  banners: { plural: 'bannières', singular: 'bannière', zero: 'aucune bannière' },
  testimonials: { plural: 'témoignages', singular: 'témoignage', zero: 'aucun témoignage' },
  featured_products: { plural: 'produits mis en avant', singular: 'produit mis en avant', zero: 'aucun produit mis en avant' },
};

/** Place restante pour une limite (Infinity sans limite). */
export function planRoom(vendor: Vendor, document: StorefrontDocument, key: DocumentLimitKey): number {
  const limit = vendor.plan_limits?.[key] ?? null;
  return limit === null ? Infinity : Math.max(0, limit - documentUsage(document, key));
}

/** true s'il reste la place d'ajouter `adding` éléments ; sinon ouvre la fenêtre « Passer à… ». */
export function askRoom(vendor: Vendor, plans: Plan[], document: StorefrontDocument, key: DocumentLimitKey, adding = 1): boolean {
  if (planRoom(vendor, document, key) >= adding) return true;
  const limit = vendor.plan_limits?.[key] ?? null;
  const used = documentUsage(document, key);
  const nouns = NOUNS[key];
  const name = vendor.plan_info.name;
  const detail =
    limit === 0
      ? `Votre offre ${name} ne comprend ${nouns.zero}.`
      : `Votre offre ${name} permet ${limit} ${limit === 1 ? nouns.singular : nouns.plural}.`;
  const plan = requiredPlan(plans, key, used + adding);
  openPlanPrompt({
    code: 'plan_limit', detail, kind: 'limit', key, limit, used,
    required_plan: plan?.code ?? null, required_plan_name: plan?.name ?? null,
    required_plan_price_month: plan?.price_month ?? null,
  });
  return false;
}

export function useDocumentRoom(key: DocumentLimitKey) {
  const { vendor, document } = useEditor();
  const { plans } = usePlans();
  return {
    room: planRoom(vendor, document, key),
    ask: (adding = 1) => askRoom(vendor, plans, document, key, adding),
  };
}
