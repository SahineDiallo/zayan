'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useVendorStorefront } from '@/src/hooks/useVendorStorefront';
import StorefrontTemplateMinimal from '@/src/components/boutique/StorefrontTemplateMinimal';
import StorefrontTemplateSplit from '@/src/components/boutique/StorefrontTemplateSplit';
import StorefrontTemplateEditorial from '@/src/components/boutique/StorefrontTemplateEditorial';
import StorefrontTemplateCosmika from '@/src/components/boutique/StorefrontTemplateCosmika';
import StorefrontTemplatePanorama from '@/src/components/boutique/StorefrontTemplatePanorama';
import StorefrontTemplateVitrine from '@/src/components/boutique/StorefrontTemplateVitrine';
import VendorProductCatalog from '@/src/components/boutique/VendorProductCatalog';

const VendorStorefrontPage = () => {
  const params = useParams();
  const slug = params.slug as string;
  const { vendor, isLoading, error } = useVendorStorefront(slug);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white">
        <div className="site-container px-4 py-16">
          <div className="w-20 h-20 mx-auto mb-6 bg-[#f8f8f8] rounded-full animate-pulse" />
          <div className="h-10 bg-[#f8f8f8] rounded w-1/2 mx-auto animate-pulse" />
          <div className="h-4 bg-[#f8f8f8] rounded w-1/3 mx-auto mt-4 animate-pulse" />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-6 mt-14">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-square bg-[#f8f8f8] rounded-[5px]" />
                <div className="mt-3 space-y-2">
                  <div className="h-3 bg-[#f8f8f8] rounded w-3/4" />
                  <div className="h-3 bg-[#f8f8f8] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !vendor) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="w-16 h-16 bg-discount/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">❌</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">Boutique introuvable</h1>
          <p className="text-sm text-body mb-6">
            Cette boutique n&apos;existe pas ou n&apos;est pas disponible pour le moment.
          </p>
          <Link
            href="/boutique"
            className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px]"
          >
            Retour à la boutique
          </Link>
        </div>
      </div>
    );
  }

  return (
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
      <VendorProductCatalog vendorSlug={vendor.slug} />
    </div>
  );
};

export default VendorStorefrontPage;
