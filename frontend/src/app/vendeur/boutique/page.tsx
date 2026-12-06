'use client';
// « Mon site » : l'éditeur de l'accueil du site de la boutique (spec §9).

import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import SiteEditor from '@/src/components/vendeur/site/SiteEditor';
import { useVendor } from '@/src/hooks/useVendor';

export default function VendorSitePage() {
  const { vendor } = useVendor();
  if (!vendor) return null;
  if (!vendor.my_permissions?.storefront) return <NoSectionAccess />;
  return <SiteEditor vendor={vendor} />;
}
