import Image from 'next/image';
import FeaturedProductCard from './FeaturedProductCard';
import VendorContactStrip from './VendorContactStrip';
import VendorBannerCarousel from './VendorBannerCarousel';
import type { Vendor } from '@/src/hooks/useVendor';
import { hasRealImage } from '@/src/lib/utils';

const StorefrontTemplateMinimal = ({ vendor }: { vendor: Vendor }) => {
  return (
    <div>
      {/* Hero — centered, typographic */}
      <section className="site-container px-4 pt-14 pb-10 text-center">
        {hasRealImage(vendor.logo) && (
          <div className="relative w-20 h-20 mx-auto mb-6 rounded-full overflow-hidden bg-[#f8f8f8] border border-[#e0e0e0]">
            <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />
          </div>
        )}
        <h1 className="text-3xl md:text-5xl font-bold text-foreground">
          {vendor.storefront_headline || vendor.name}
        </h1>
        {vendor.storefront_subheadline && (
          <p className="mt-4 text-base text-body max-w-xl mx-auto">{vendor.storefront_subheadline}</p>
        )}
      </section>

      {(vendor.banners.length > 0 || hasRealImage(vendor.banner)) && (
        <section className="site-container px-4 mb-14">
          <div className="relative w-full h-[220px] md:h-[280px] rounded-[5px] overflow-hidden bg-[#f8f8f8]">
            <VendorBannerCarousel vendor={vendor} />
          </div>
        </section>
      )}

      {vendor.featured_products.length > 0 && (
        <section className="site-container px-4 py-4 md:py-6">
          <h2 className="text-xl md:text-2xl font-bold text-foreground text-center mb-8">Produits en vedette</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-6">
            {vendor.featured_products.map((product) => (
              <FeaturedProductCard key={product.pkId} product={product} />
            ))}
          </div>
        </section>
      )}

      {vendor.description && (
        <section className="site-container px-4 py-14 text-center border-t border-[#eee] mt-8">
          <h2 className="text-xl font-bold text-foreground mb-4">À propos</h2>
          <p className="text-base text-body max-w-2xl mx-auto leading-relaxed">{vendor.description}</p>
        </section>
      )}

      <section className="site-container px-4 pb-14">
        <VendorContactStrip vendor={vendor} />
      </section>
    </div>
  );
};

export default StorefrontTemplateMinimal;
