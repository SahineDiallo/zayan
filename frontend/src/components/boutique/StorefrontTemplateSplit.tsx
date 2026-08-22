import Image from 'next/image';
import FeaturedProductCard from './FeaturedProductCard';
import VendorContactStrip from './VendorContactStrip';
import type { Vendor } from '@/src/hooks/useVendor';
import { hasRealImage } from '@/src/lib/utils';

const StorefrontTemplateSplit = ({ vendor }: { vendor: Vendor }) => {
  return (
    <div>
      {/* Hero — banner left, info card right */}
      <section className="site-container px-4 pt-8 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          <div className="relative h-[280px] lg:h-auto rounded-[5px] overflow-hidden bg-[#f8f8f8]">
            {hasRealImage(vendor.banner) ? (
              <Image src={vendor.banner} alt="" fill className="object-cover" />
            ) : null}
          </div>

          <div className="border border-[#e0e0e0] rounded-[5px] p-8 flex flex-col justify-center">
            {hasRealImage(vendor.logo) && (
              <div className="relative w-16 h-16 mb-5 rounded-full overflow-hidden bg-[#f8f8f8] border border-[#e0e0e0]">
                <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />
              </div>
            )}
            <h1 className="text-2xl md:text-3xl font-bold text-foreground">
              {vendor.storefront_headline || vendor.name}
            </h1>
            {vendor.storefront_subheadline && (
              <p className="mt-3 text-base text-body">{vendor.storefront_subheadline}</p>
            )}
            <VendorContactStrip vendor={vendor} className="justify-start mt-6" />
          </div>
        </div>
      </section>

      {vendor.featured_products.length > 0 && (
        <section className="py-4 md:py-6">
          <h2 className="site-container px-4 text-xl md:text-2xl font-bold text-foreground mb-6">
            Produits en vedette
          </h2>
          <div className="site-container px-4 flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {vendor.featured_products.map((product) => (
              <FeaturedProductCard key={product.pkId} product={product} className="w-56 shrink-0" />
            ))}
          </div>
        </section>
      )}

      {vendor.description && (
        <section className="site-container px-4 py-14 border-t border-[#eee] mt-8">
          <h2 className="text-xl font-bold text-foreground mb-4">À propos</h2>
          <p className="text-base text-body max-w-2xl leading-relaxed">{vendor.description}</p>
        </section>
      )}
    </div>
  );
};

export default StorefrontTemplateSplit;
