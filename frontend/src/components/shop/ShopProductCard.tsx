'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import { useCart } from '@/src/hooks/useCart';
import { hasRealImage } from '@/src/lib/utils';
import { realPromo } from '@/src/lib/pricing';
import { shopUrl } from '@/src/lib/shopUrl';
import type { Product } from '@/src/lib/api';
import { useMarketplaceHref, useOnShopSubdomain } from '@/src/components/boutique/ShopSubdomainContext';

interface ShopProductCardProps {
  product: Product;
}

const ShopProductCard = ({ product }: ShopProductCardProps) => {
  const { addToCart, isAddingItem } = useCart();
  const router = useRouter();
  const [wishlisted, setWishlisted] = useState(false);
  const [adding, setAdding] = useState(false);
  // Vitrine servie sur son sous-domaine : pas d'ajout rapide (le panier de ce
  // sous-domaine serait distinct de celui de zayan-sn.com), la carte mène à
  // la fiche produit du site principal. Voir ShopSubdomainContext.
  const onShopSubdomain = useOnShopSubdomain();
  const marketplaceHref = useMarketplaceHref();

  const primaryImage = product.images?.[0]?.image ?? product.image;
  const hoverImage = product.images?.[1]?.image ?? null;

  const promoVariant = product.variants?.find((v) => realPromo(v.price, v.promo_price) != null);
  const displayVariant = promoVariant ?? product.variants?.[0];
  const price = displayVariant ? Number(displayVariant.price) : Number(product.min_price);
  const promoPrice = displayVariant ? realPromo(displayVariant.price, displayVariant.promo_price) : null;
  const discountPct = promoPrice != null && price > 0 ? Math.round(((price - promoPrice) / price) * 100) : 0;

  const isMultiVariant = (product.variants?.length ?? 0) > 1;
  const inStock = (displayVariant?.stock ?? 0) > 0;

  const toggleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setWishlisted((prev) => !prev);
  };

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!displayVariant || adding || !inStock) return;
    setAdding(true);
    try {
      await addToCart({
        product_id: product.pkId,
        variant_id: displayVariant.pkId,
        quantity: 1,
        name: product.name,
        slug: product.slug,
        price: promoPrice ?? price,
        original_price: promoPrice != null ? price : null,
        image: hasRealImage(displayVariant.image) ? displayVariant.image : product.image,
        variant_display: [displayVariant.size, displayVariant.color].filter(Boolean).join(' - ') || undefined,
        sku: displayVariant.sku || product.sku,
        stock: displayVariant.stock,
      });
    } finally {
      setAdding(false);
    }
  };

  return (
    <Link href={marketplaceHref(`/produits/${product.slug}`)} className="group block overflow-hidden border border-[#e0e0e0] rounded-[5px]">
      <div className="relative aspect-square bg-[#f8f8f8] overflow-hidden">
        {discountPct > 0 && (
          <span className="absolute top-2 left-2 z-10 bg-discount text-white text-xs font-semibold px-2 py-1 rounded">
            -{discountPct}%
          </span>
        )}
        <button
          type="button"
          onClick={toggleWishlist}
          aria-label="Ajouter aux favoris"
          aria-pressed={wishlisted}
          className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-white shadow flex items-center justify-center hover:scale-105 transition-transform md:opacity-0 md:group-hover:opacity-100"
        >
          <Heart className={`w-3.5 h-3.5 ${wishlisted ? 'fill-discount text-discount' : 'text-foreground'}`} />
        </button>
        {primaryImage && (
          <Image
            src={primaryImage}
            alt={product.name}
            fill
            sizes="(max-width: 768px) 50vw, 25vw"
            className={`object-cover transition-opacity duration-300 ${hoverImage ? 'group-hover:opacity-0' : ''}`}
          />
        )}
        {hoverImage && (
          <Image
            src={hoverImage}
            alt=""
            fill
            sizes="(max-width: 768px) 50vw, 25vw"
            className="object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
          />
        )}
      </div>
      <div className="relative p-3 pb-14 overflow-hidden">
        {product.vendor && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push(shopUrl(product.vendor!.slug));
            }}
            className="block text-xs text-body uppercase tracking-wide mb-1 hover:text-primary transition-colors relative z-10"
          >
            {product.vendor.name}
          </button>
        )}
        <h3 className="text-sm font-medium text-foreground line-clamp-2 min-h-10 group-hover:text-primary transition-colors">
          {product.name}
        </h3>
        <div className="mt-2">
          {promoPrice != null ? (
            <>
              <span className="text-body text-sm line-through mr-2">{price.toLocaleString('fr-FR')} FCFA</span>
              <span className="text-foreground text-base font-semibold">{promoPrice.toLocaleString('fr-FR')} FCFA</span>
            </>
          ) : (
            <span className="text-foreground text-base font-semibold">{price.toLocaleString('fr-FR')} FCFA</span>
          )}
        </div>
        {isMultiVariant || onShopSubdomain ? (
          <span className="absolute left-3 right-3 bottom-3 block text-center bg-primary group-hover:bg-primary-dark transition-all duration-300 ease-out text-white text-sm font-semibold py-2.5 rounded-md md:opacity-0 md:translate-y-2 md:group-hover:opacity-100 md:group-hover:translate-y-0">
            {isMultiVariant ? 'Voir les options' : 'Voir le produit'}
          </span>
        ) : (
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={adding || isAddingItem || !inStock}
            className="absolute left-3 right-3 bottom-3 block text-center bg-primary group-hover:bg-primary-dark transition-all duration-300 ease-out text-white text-sm font-semibold py-2.5 rounded-md md:opacity-0 md:translate-y-2 md:group-hover:opacity-100 md:group-hover:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {!inStock ? 'Rupture de stock' : adding ? 'Ajout...' : 'Ajouter au panier'}
          </button>
        )}
      </div>
    </Link>
  );
};

export default ShopProductCard;
