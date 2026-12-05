import Image from 'next/image';
import Link from 'next/link';
import { hasRealImage } from '@/src/lib/utils';
import type { FeaturedProductMini } from '@/src/hooks/useVendor';
import { useMarketplaceHref } from './ShopSubdomainContext';

interface FeaturedProductCardProps {
  product: FeaturedProductMini;
  className?: string;
}

// A lighter-weight sibling of ShopProductCard.tsx — the storefront's
// featured_products only carries {pkId, name, slug, image, min_price}
// (deliberately, to avoid a Vendor→Product→Vendor serialization cycle
// backend-side), not the full variant/category data ShopProductCard needs
// for its interactive add-to-cart/wishlist buttons. This links straight to
// the real product page instead, where that full interactivity lives.
const FeaturedProductCard = ({ product, className = '' }: FeaturedProductCardProps) => {
  const marketplaceHref = useMarketplaceHref();
  return (
    <Link
      href={marketplaceHref(`/produits/${product.slug}`)}
      className={`group block overflow-hidden border border-[#e0e0e0] rounded-[5px] ${className}`}
    >
      <div className="relative aspect-square bg-[#f8f8f8] overflow-hidden">
        {hasRealImage(product.image) && (
          <Image
            src={product.image}
            alt={product.name}
            fill
            sizes="(max-width: 768px) 50vw, 25vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
      </div>
      <div className="p-3">
        <h3 className="text-sm font-medium text-foreground line-clamp-2 min-h-10 group-hover:text-primary transition-colors">
          {product.name}
        </h3>
        <p className="mt-1.5 text-foreground text-base font-semibold">
          {parseFloat(String(product.min_price)).toLocaleString('fr-FR')} FCFA
        </p>
      </div>
    </Link>
  );
};

export default FeaturedProductCard;
