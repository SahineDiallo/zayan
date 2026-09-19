import Image from 'next/image';
import FeaturedProductCard from './FeaturedProductCard';
import VendorContactStrip from './VendorContactStrip';
import VendorBannerCarousel from './VendorBannerCarousel';
import type { Vendor } from '@/src/hooks/useVendor';
import { hasRealImage } from '@/src/lib/utils';

const StorefrontTemplateEditorial = ({ vendor }: { vendor: Vendor }) => {
  return (
    <div>
      {/* Hero — full-bleed magazine banner with overlaid logo + headline */}
      <section className="relative w-full h-[320px] md:h-[440px] bg-[#f8f8f8] overflow-hidden">
        <div className="absolute inset-0">
          <VendorBannerCarousel vendor={vendor} priority />
        </div>
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
        <div className="absolute inset-0 z-10 flex items-end">
          <div className="site-container px-4 pb-8 flex items-center gap-4">
            {hasRealImage(vendor.logo) && (
              <div className="relative w-14 h-14 md:w-16 md:h-16 shrink-0 rounded-full overflow-hidden border-2 border-white">
                <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />
              </div>
            )}
            <h1 className="text-2xl md:text-4xl font-bold text-white">
              {vendor.storefront_headline || vendor.name}
            </h1>
          </div>
        </div>
      </section>

      {vendor.storefront_subheadline && (
        <p className="site-container px-4 pt-5 text-sm text-body">{vendor.storefront_subheadline}</p>
      )}

      {vendor.featured_products.length > 0 && (
        <section className="site-container px-4 py-10 md:py-14">
          <h2 className="text-xl md:text-2xl font-bold text-foreground mb-6">Produits en vedette</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {vendor.featured_products.map((product, index) => (
              <FeaturedProductCard
                key={product.pkId}
                product={product}
                className={index === 0 ? 'col-span-2 row-span-2' : ''}
              />
            ))}
          </div>
        </section>
      )}

      {vendor.description && (
        <section className="site-container px-4 py-14 border-t border-[#eee]">
          <blockquote className="text-xl md:text-2xl font-medium text-foreground leading-snug max-w-3xl mx-auto text-center">
            &ldquo;{vendor.description}&rdquo;
          </blockquote>
        </section>
      )}

      <section className="site-container px-4 pb-14">
        <VendorContactStrip vendor={vendor} />
      </section>
    </div>
  );
};

export default StorefrontTemplateEditorial;
