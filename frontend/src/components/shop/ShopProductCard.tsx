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
import { useShopSite, useSiteHref } from '@/src/components/boutique/ShopSiteContext';

interface ShopProductCardProps {
  product: Product;
}

const ShopProductCard = ({ product }: ShopProductCardProps) => {
  const { addToCart, isAddingItem } = useCart();
  const router = useRouter();
  const [wishlisted, setWishlisted] = useState(false);
  const [adding, setAdding] = useState(false);
  // Site d'une boutique : la carte mène à sa fiche produit, dans son site
  // (voir ShopSiteContext) ; pas de nom de boutique, tous les produits sont
  // les siens.
  const inShopSite = useShopSite() !== null;
  const siteHref = useSiteHref();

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
    <Link
      href={siteHref(`/produits/${product.slug}`)}
      data-product-card
      // Sur le site d'une boutique, la carte prend les couleurs et les arrondis
      // du thème (variables posées par ThemeRoot) ; sur le marketplace, les
      // valeurs de repli gardent la carte d'origine.
      className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-card,5px)] border border-[var(--line,#e0e0e0)] bg-[var(--surface,transparent)] transition-shadow in-data-[theme=BISSAP]:border-2 in-data-[theme=BISSAP]:border-[var(--ink)] in-data-[theme=BISSAP]:hover:shadow-[6px_6px_0_var(--brand)] in-data-[theme=SALOUM]:border-transparent in-data-[theme=THIOURAYE]:hover:border-[var(--link)] in-data-[theme=TERANGA]:border-transparent in-data-[theme=TERANGA]:shadow-[0_1px_3px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.04)] in-data-[theme=TERANGA]:hover:shadow-[0_2px_6px_rgba(0,0,0,0.1),0_10px_24px_rgba(0,0,0,0.06)]"
    >
      <div className="relative aspect-square bg-[var(--surface-alt,#f8f8f8)] overflow-hidden">
        {discountPct > 0 && (
          <span className="absolute top-2 left-2 z-10 rounded-[var(--radius-button,0.25rem)] bg-discount px-2 py-1 text-xs font-semibold text-white">
            -{discountPct}%
          </span>
        )}
        <button
          type="button"
          onClick={toggleWishlist}
          aria-label="Ajouter aux favoris"
          aria-pressed={wishlisted}
          className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-[var(--surface,#fff)] shadow flex items-center justify-center hover:scale-105 transition-transform md:opacity-0 md:group-hover:opacity-100"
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
      <div className="flex flex-1 flex-col p-3">
        {product.vendor && !inShopSite && (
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
        {/* Chaque prix reste sur une ligne : « 3 900 » et « FCFA » ne se séparent pas. */}
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
          {promoPrice != null ? (
            <>
              <span className="whitespace-nowrap text-sm text-body line-through">{price.toLocaleString('fr-FR')} FCFA</span>
              <span className="whitespace-nowrap text-base font-semibold text-foreground">{promoPrice.toLocaleString('fr-FR')} FCFA</span>
            </>
          ) : (
            <span className="whitespace-nowrap text-base font-semibold text-foreground">{price.toLocaleString('fr-FR')} FCFA</span>
          )}
        </div>
        {/* Bouton toujours visible, en bas de la carte : les boutons d'une
            même rangée restent alignés, sans vide sous le prix. */}
        <div className="mt-auto pt-3">
          {isMultiVariant ? (
            <span className="block w-full rounded-[var(--radius-button,0.375rem)] bg-[var(--brand,var(--color-primary))] py-2.5 text-center text-sm font-semibold text-[var(--on-brand,#fff)] transition-opacity hover:opacity-90 in-data-[theme=BISSAP]:font-bold in-data-[theme=SALOUM]:border in-data-[theme=SALOUM]:border-[var(--ink)] in-data-[theme=SALOUM]:bg-transparent in-data-[theme=SALOUM]:font-medium in-data-[theme=SALOUM]:tracking-[0.06em] in-data-[theme=SALOUM]:text-[var(--ink)]">
              Voir les options
            </span>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={adding || isAddingItem || !inStock}
              className="block w-full rounded-[var(--radius-button,0.375rem)] bg-[var(--brand,var(--color-primary))] py-2.5 text-center text-sm font-semibold text-[var(--on-brand,#fff)] transition-opacity hover:opacity-90 in-data-[theme=BISSAP]:font-bold in-data-[theme=SALOUM]:border in-data-[theme=SALOUM]:border-[var(--ink)] in-data-[theme=SALOUM]:bg-transparent in-data-[theme=SALOUM]:font-medium in-data-[theme=SALOUM]:tracking-[0.06em] in-data-[theme=SALOUM]:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {!inStock ? 'Rupture de stock' : adding ? 'Ajout...' : 'Ajouter au panier'}
            </button>
          )}
        </div>
      </div>
    </Link>
  );
};

export default ShopProductCard;
