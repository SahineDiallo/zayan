'use client';

// Corps de la vitrine d'une boutique : le modèle choisi par le marchand, puis
// son catalogue. Composant client, comme l'était toute la page avant d'être
// rendue par le serveur (app/boutiques/[slug]/page.tsx) : les modèles gardent
// exactement le même fonctionnement.

import type { Vendor } from '@/src/hooks/useVendor';
import type { ProductsResponse } from '@/src/hooks/useFilteredProducts';
import StorefrontTemplateMinimal from '@/src/components/boutique/StorefrontTemplateMinimal';
import StorefrontTemplateSplit from '@/src/components/boutique/StorefrontTemplateSplit';
import StorefrontTemplateEditorial from '@/src/components/boutique/StorefrontTemplateEditorial';
import StorefrontTemplateCosmika from '@/src/components/boutique/StorefrontTemplateCosmika';
import StorefrontTemplatePanorama from '@/src/components/boutique/StorefrontTemplatePanorama';
import StorefrontTemplateVitrine from '@/src/components/boutique/StorefrontTemplateVitrine';
import VendorProductCatalog from '@/src/components/boutique/VendorProductCatalog';
import { ShopSubdomainProvider } from '@/src/components/boutique/ShopSubdomainContext';

interface StorefrontViewProps {
  vendor: Vendor;
  initialProducts: ProductsResponse | null;
  onSubdomain: boolean;
}

const StorefrontView = ({ vendor, initialProducts, onSubdomain }: StorefrontViewProps) => (
  <ShopSubdomainProvider onSubdomain={onSubdomain}>
    <div>
      {vendor.storefront_template === 'SPLIT' ? (
        <StorefrontTemplateSplit vendor={vendor} />
      ) : vendor.storefront_template === 'EDITORIAL' ? (
        <StorefrontTemplateEditorial vendor={vendor} />
      ) : vendor.storefront_template === 'COSMIKA' ? (
        <StorefrontTemplateCosmika vendor={vendor} />
      ) : vendor.storefront_template === 'PANORAMA' ? (
        <StorefrontTemplatePanorama vendor={vendor} />
      ) : vendor.storefront_template === 'VITRINE' ? (
        <StorefrontTemplateVitrine vendor={vendor} />
      ) : (
        <StorefrontTemplateMinimal vendor={vendor} />
      )}
      <VendorProductCatalog vendorSlug={vendor.slug} initialProducts={initialProducts} />
    </div>
  </ShopSubdomainProvider>
);

export default StorefrontView;
