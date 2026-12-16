'use client';

// Fiche produit, affichée sur la marketplace (app/produits/[slug]) et dans le
// site des boutiques (app/boutiques/[slug]/produits/[produit]). Ses liens
// (panier, commande, catalogue) passent par useSiteHref() : dans le site
// d'une boutique, ils restent dans ce site.
//
// Dans le site d'une boutique, la fiche arrive déjà lue par le serveur
// (initialProduct) : le HTML envoyé contient le nom, le prix, les photos et
// la description, pour les moteurs de recherche. Ce qui dépend du panier du
// visiteur n'apparaît qu'une fois le panier relu dans le navigateur (voir
// useCartRestored).

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Heart, ChevronLeft, ChevronRight, Check, Shield,
  Loader2, ShoppingBag, AlertCircle, RefreshCw, Share2,
} from 'lucide-react';
import QuantityStepper from '@/src/components/ui/QuantityStepper';
import ShareToast from '@/src/components/ui/ShareToast';
import SimilarProducts from '@/src/components/produit/SimilarProducts';
import ProductVideos from '@/src/components/produit/ProductVideos';
import { useIsMobile } from '@/src/hooks/use-mobile';
import { useProductDetails } from '@/src/hooks/useProductDetails';
import { realPromo } from '@/src/lib/pricing';
import RichText from '@/src/components/RichText';
import { isBlankRichText } from '@/src/lib/sanitizeHtml';
import { useCart, useCartRestored } from '@/src/hooks/useCart';
import type { ProductDetail, ProductVariant } from '@/src/lib/api';
import Image from 'next/image';
import Link from 'next/link';
import { hasRealImage } from '@/src/lib/utils';
import { useShopHref, useShopSite, useSiteHref } from '@/src/components/boutique/ShopSiteContext';
import { categoryPath } from '@/src/lib/storefront/shopCategories';

// ─── Attribute helpers ─────────────────────────────────────────────────────────
// Real variants carry attribute_values (e.g. Couleur: Rouge Passion), not the
// legacy size/color fields — every seeded/vendor-created variant uses this.
//
// A variant can end up with none at all (a data gap — e.g. created without
// picking a value, or its attribute value got deleted after the fact): left
// alone, it silently drops out of every group entirely, so a multi-variant
// product can end up showing no selector at all, or losing the one button
// that would get you back to whichever variant happened to load by default.
// FALLBACK_ATTRIBUTE_NAME groups every such variant into its own always-
// present section instead, labeled by its SKU, so there's always something
// clickable — not as nice as a real attribute, but never invisible.
const FALLBACK_ATTRIBUTE_NAME = 'Options';

type AttributeGroups = Record<string, string[]>;

const fallbackLabel = (variant: ProductVariant, index: number) => variant.sku || `Variante ${index + 1}`;

const getSelectedAttrs = (variant: ProductVariant | null, fallbackIndex?: number): Record<string, string> => {
  if (!variant) return {};
  if (variant.attribute_values?.length) {
    return Object.fromEntries(variant.attribute_values.map((av) => [av.attribute_name, av.value]));
  }
  return { [FALLBACK_ATTRIBUTE_NAME]: fallbackLabel(variant, fallbackIndex ?? 0) };
};

/** Variante affichée tant que le client n'en a pas choisi : la première en stock, sinon la première. */
const defaultVariant = (product: ProductDetail | null): ProductVariant | null =>
  product?.variants?.find((v) => v.stock > 0) ?? product?.variants?.[0] ?? null;

// ─── Toasts ───────────────────────────────────────────────────────────────────

const CartToast = ({
  show,
  productName,
  onClose,
}: {
  show: boolean;
  productName: string | null;
  onClose: () => void;
}) => {
  const siteHref = useSiteHref();
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-foreground text-background
                     px-5 py-3 rounded-full shadow-lg flex items-center gap-3 whitespace-nowrap"
        >
          <Check className="w-4 h-4 text-green-400 shrink-0" />
          <span className="text-sm font-medium">
            {productName ? `"${productName}" ajouté au panier` : 'Ajouté au panier'}
          </span>
          <Link
            href={siteHref('/panier')}
            onClick={onClose}
            className="text-sm font-semibold underline underline-offset-2 hover:opacity-80 ml-1"
          >
            Voir le panier
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const ErrorToast = ({
  message,
  onClose,
}: {
  message: string | null;
  onClose: () => void;
}) => (
  <AnimatePresence>
    {message && (
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-discount text-white
                   px-5 py-3 rounded-full shadow-lg flex items-center gap-3 whitespace-nowrap"
      >
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span className="text-sm font-medium">{message}</span>
      </motion.div>
    )}
  </AnimatePresence>
);

const StockWarningToast = ({
  show,
  message,
}: {
  show: boolean;
  message: string;
}) => (
  <AnimatePresence>
    {show && (
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-yellow-500 text-white
                   px-5 py-3 rounded-full shadow-lg flex items-center gap-3 whitespace-nowrap"
      >
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span className="text-sm font-medium">{message}</span>
      </motion.div>
    )}
  </AnimatePresence>
);

// ─── Main Component ───────────────────────────────────────────────────────────

const ProductDetailsView = ({ slug, initialProduct }: { slug: string; initialProduct?: ProductDetail }) => {
  const router = useRouter();
  const siteHref = useSiteHref();
  // Dans le site d'une boutique, la catégorie a sa propre page ; sur la
  // marketplace, le catalogue filtré.
  const shopSite = useShopSite();
  const shopHref = useShopHref();
  const categoryHref = (slug: string) =>
    shopSite ? shopHref(categoryPath(slug)) : siteHref(`/boutique?categories=${slug}`);
  const isMobile = useIsMobile();

  const {
    addToCart,
    isAddingItem,
    isValidatingStock,
    isInCart,
    getItemQuantity,
    error: cartError,
    lastAddedItem,
  } = useCart();
  const cartRestored = useCartRestored();

  const { product, isLoading, error } = useProductDetails(slug, initialProduct);

  // Local state
  const [selectedImage, setSelectedImage] = useState(0);
  // Calculée au rendu (et non dans un effet) : le serveur affiche déjà le
  // prix et le stock de la variante par défaut.
  const [chosenVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const selectedVariant = chosenVariant ?? defaultVariant(product);
  const [quantity, setQuantity] = useState(1);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'ingredients'>('details');
  const [imageError, setImageError] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [showStockWarning, setShowStockWarning] = useState(false);
  const [stockWarningMessage, setStockWarningMessage] = useState('');
  const [showShareToast, setShowShareToast] = useState(false);

  // Show toast when item is added
  useEffect(() => {
    if (lastAddedItem) {
      setShowSuccessToast(true);
      const timer = setTimeout(() => setShowSuccessToast(false), 3500);
      return () => clearTimeout(timer);
    }
  }, [lastAddedItem]);

  const currentQuantityInCart = selectedVariant && cartRestored
    ? getItemQuantity(product?.pkId || '', selectedVariant.pkId)
    : 0;

  const getValidImageUrl = (url: string | null | undefined): string => {
    if (!url) return '/images/default-product.png';
    const cleanUrl = url.replace('/media/media/', '/media/');
    if (cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) return cleanUrl;
    const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace('/api', '');
    return cleanUrl.startsWith('/') ? `${backendUrl}${cleanUrl}` : `${backendUrl}/${cleanUrl}`;
  };

  const allImages = product
    ? [
        // The vendor's full uploaded gallery (real multi-image set) — falls
        // back to the single cover image only if no gallery was uploaded.
        ...(product.images && product.images.length > 0
          ? [...product.images].sort((a, b) => a.position - b.position).map((img) => img.image)
          : [product.image]),
        ...(product.variants?.map((v) => v.image).filter(hasRealImage) || []),
      ].filter((img, index, self) => img && self.indexOf(img) === index)
    : [];

  // Sync image with selected variant
  useEffect(() => {
    if (selectedVariant?.image && hasRealImage(selectedVariant.image) && allImages.includes(selectedVariant.image)) {
      const idx = allImages.indexOf(selectedVariant.image);
      setSelectedImage(idx);
    }
  }, [selectedVariant, allImages]);

  const getAttributeGroups = (): AttributeGroups | null => {
    if (!product?.variants?.length) return null;
    const groups: AttributeGroups = {};
    product.variants.forEach((v, i) => {
      const vAttrs = getSelectedAttrs(v, i);
      Object.entries(vAttrs).forEach(([name, value]) => {
        if (!groups[name]) groups[name] = [];
        if (!groups[name].includes(value)) groups[name].push(value);
      });
    });
    return Object.keys(groups).length > 0 ? groups : null;
  };

  const findVariantByAttrs = (attrs: Record<string, string>): ProductVariant | undefined => {
    return product?.variants?.find((v, i) => {
      const vAttrs = getSelectedAttrs(v, i);
      return Object.entries(attrs).every(([k, val]) => vAttrs[k] === val);
    });
  };

  const handleAddToCart = async () => {
    if (!product || !inStock) return;

    const maxStock = selectedVariant?.stock ?? product.stock ?? 0;

    if (quantity > maxStock) {
      setStockWarningMessage(`Stock insuffisant. Maximum: ${maxStock}`);
      setShowStockWarning(true);
      setTimeout(() => setShowStockWarning(false), 4000);
      return;
    }

    const addPromo = selectedVariant ? realPromo(selectedVariant.price, selectedVariant.promo_price) : null;
    const currentPrice = addPromo ?? selectedVariant?.price ?? product.min_price;
    const originalPrice = addPromo != null && selectedVariant ? selectedVariant.price : null;

    await addToCart({
      product_id: product.pkId,
      variant_id: selectedVariant?.pkId || null,
      quantity,
      name: product.name,
      slug: product.slug,
      price: parseFloat(String(currentPrice)),
      original_price: originalPrice != null ? parseFloat(String(originalPrice)) : null,
      image: hasRealImage(selectedVariant?.image) ? selectedVariant.image : product.image,
      variant_display: selectedVariant?.attribute_values?.length
        ? selectedVariant.attribute_values.map((av) => av.value).join(' / ')
        : undefined,
      sku: selectedVariant?.sku || product.sku,
      stock: maxStock,
    });
  };

  const handleBuyNow = async () => {
    await handleAddToCart();
    router.push(siteHref('/commander'));
  };

  const handleShare = async () => {
    if (!product) return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, url });
      } catch {
        // user cancelled — no-op
      }
    } else {
      await navigator.clipboard.writeText(url);
      setShowShareToast(true);
      setTimeout(() => setShowShareToast(false), 2500);
    }
  };

  const handleQuantityChange = (newQuantity: number) => {
    const maxStock = selectedVariant?.stock ?? product?.stock ?? 99;
    setQuantity(Math.min(Math.max(1, newQuantity), maxStock));
  };

  // ─── Loading Skeleton ──────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="site-container px-4 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
            <div className="lg:sticky lg:top-4 lg:self-start">
              <div className="flex gap-4">
                <div className="hidden lg:flex flex-col gap-3 w-20">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="aspect-square bg-[var(--surface-alt,#f8f8f8)] rounded-lg animate-pulse" />
                  ))}
                </div>
                <div className="flex-1 aspect-square bg-[var(--surface-alt,#f8f8f8)] rounded-lg animate-pulse" />
              </div>
            </div>
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="h-4 bg-[var(--surface-alt,#f8f8f8)] rounded w-1/4 animate-pulse" />
                <div className="h-8 bg-[var(--surface-alt,#f8f8f8)] rounded w-3/4 animate-pulse" />
                <div className="h-4 bg-[var(--surface-alt,#f8f8f8)] rounded w-1/3 animate-pulse" />
              </div>
              <div className="h-12 bg-[var(--surface-alt,#f8f8f8)] rounded w-1/2 animate-pulse" />
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className="h-4 bg-[var(--surface-alt,#f8f8f8)] rounded animate-pulse"
                    style={{ width: `${90 - i * 15}%` }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="w-16 h-16 bg-discount/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">❌</span>
          </div>
          <h1 className="text-2xl font-semibold mb-2">Produit introuvable</h1>
          <p className="text-body mb-6">
            Le produit que vous recherchez n'existe pas ou a été supprimé.
          </p>
          <Link
            href={siteHref('/boutique')}
            className="inline-block bg-action hover:bg-action-dark transition-colors text-on-action text-sm font-semibold px-5 py-2.5 rounded-md"
          >
            Retour à la boutique
          </Link>
        </div>
      </div>
    );
  }

  const isSimpleProduct = product.product_type === 'SIMPLE';
  const attributeGroups = getAttributeGroups();
  const selectedAttrs = getSelectedAttrs(selectedVariant);
  const effPromo = selectedVariant ? realPromo(selectedVariant.price, selectedVariant.promo_price) : null;
  const currentPrice = effPromo ?? selectedVariant?.price ?? product.min_price;
  const originalPrice = effPromo != null && selectedVariant ? selectedVariant.price : null;
  const inStock = selectedVariant
    ? selectedVariant.stock > 0
    : product.variants?.some((v) => v.stock > 0) ?? false;
  const discountPct = effPromo != null && selectedVariant
    ? Math.round(((selectedVariant.price - effPromo) / selectedVariant.price) * 100)
    : 0;

  const itemInCart = selectedVariant && cartRestored ? isInCart(product.pkId, selectedVariant.pkId) : false;

  return (
    <>
      <div className="min-h-screen bg-background">
        {/* Breadcrumb */}
        <div className="bg-[var(--surface-alt,#f8f8f8)]">
          <div className="site-container px-4 py-4">
            <nav className="text-sm text-body flex items-center gap-1.5 flex-wrap">
              <Link href={siteHref('/')} className="hover:text-primary transition-colors">Accueil</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link href={siteHref('/boutique')} className="hover:text-primary transition-colors">Boutique</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <Link
                href={categoryHref(product.category.slug)}
                className="hover:text-primary transition-colors"
              >
                {product.category.name}
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-foreground line-clamp-1">{product.name}</span>
            </nav>
          </div>
        </div>

        <div className="site-container px-4 py-8 pb-24 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">

            {/* ── Image Gallery ── */}
            <div className="lg:sticky lg:top-6 lg:self-start" style={{ height: 'fit-content' }}>
              <div className="flex gap-4">
                {!isMobile && allImages.length > 1 && (
                  <div className="flex flex-col gap-2.5 w-19 shrink-0">
                    {allImages.map((img, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setSelectedImage(idx);
                          setImageLoading(true);
                          setImageError(false);
                        }}
                        className={`aspect-square rounded-lg overflow-hidden border-2 transition-all shrink-0 ${
                          idx === selectedImage
                            ? 'border-foreground ring-2 ring-foreground/15'
                            : 'border-[var(--line,#e0e0e0)] hover:border-foreground/40'
                        }`}
                      >
                        <div className="relative w-full h-full bg-[var(--surface-alt,#f8f8f8)]">
                          <Image src={getValidImageUrl(img)} alt="" fill sizes="76px" unoptimized className="object-cover" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="relative aspect-square bg-[var(--surface-alt,#f8f8f8)] rounded-xl overflow-hidden">
                    {imageLoading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[var(--surface-alt,#f8f8f8)] z-10">
                        <Loader2 className="w-8 h-8 animate-spin text-body/50" />
                      </div>
                    )}

                    {/* initial={false} : pas de fondu au premier affichage, sinon
                        le HTML du serveur montre la photo transparente
                        (opacity: 0) jusqu'au chargement du JavaScript. */}
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={selectedImage}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="relative w-full h-full"
                      >
                        {!imageError ? (
                          <Image
                            src={getValidImageUrl(allImages[selectedImage])}
                            alt={product.name}
                            fill
                            sizes="(max-width: 1024px) 100vw, 50vw"
                            className="object-cover"
                            unoptimized
                            priority={selectedImage === 0}
                            onLoad={() => setImageLoading(false)}
                            onError={() => { setImageError(true); setImageLoading(false); }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[var(--surface-alt,#f8f8f8)]">
                            <span className="text-6xl">📦</span>
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>

                    {allImages.length > 1 && (
                      <>
                        <button
                          onClick={() => {
                            setSelectedImage((p) => (p - 1 + allImages.length) % allImages.length);
                            setImageLoading(true);
                            setImageError(false);
                          }}
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-background/80 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-background transition-colors z-20 shadow-sm"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setSelectedImage((p) => (p + 1) % allImages.length);
                            setImageLoading(true);
                            setImageError(false);
                          }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-background/80 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-background transition-colors z-20 shadow-sm"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    {isMobile && allImages.length > 1 && (
                      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-20">
                        {allImages.map((_, idx) => (
                          <button
                            key={idx}
                            onClick={() => { setSelectedImage(idx); setImageLoading(true); setImageError(false); }}
                            className={`w-2 h-2 rounded-full transition-all ${
                              idx === selectedImage ? 'bg-foreground w-4' : 'bg-foreground/30'
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    <button
                      onClick={() => setIsWishlisted((w) => !w)}
                      aria-label="Ajouter aux favoris"
                      className="absolute top-4 right-4 w-9 h-9 bg-background/80 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-background transition-colors z-20 shadow-sm"
                    >
                      <Heart className={`w-4 h-4 transition-colors ${isWishlisted ? 'fill-discount text-discount' : 'text-foreground'}`} />
                    </button>

                    <div className="absolute top-4 left-4 flex flex-col gap-2 z-20">
                      {discountPct > 0 && (
                        <span className="bg-discount text-white px-2.5 py-1 rounded-full text-xs font-semibold">
                          -{discountPct}%
                        </span>
                      )}
                      {product.is_new && (
                        <span className="bg-blue-500 text-white px-2.5 py-1 rounded-full text-xs font-semibold">
                          Nouveau
                        </span>
                      )}
                      {product.is_best_seller && (
                        <span className="bg-amber-500 text-white px-2.5 py-1 rounded-full text-xs font-semibold">
                          Best seller
                        </span>
                      )}
                    </div>

                    {isValidatingStock && (
                      <div className="absolute bottom-4 right-4 bg-background/80 backdrop-blur-sm px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 z-20">
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Synchronisation...
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* ── Product Info ── */}
            <div className="space-y-5">
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  {product.vendor && (
                    <p className="text-xs text-body uppercase tracking-widest font-medium">
                      {product.vendor.name}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label="Partager"
                    className="shrink-0 text-body hover:text-primary transition-colors"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
                <h1 className="text-2xl lg:text-3xl font-bold text-foreground leading-snug mb-3">
                  {product.name}
                </h1>
                <Link
                  href={categoryHref(product.category.slug)}
                  className="inline-flex items-center text-xs text-body hover:text-primary transition-colors border border-[var(--line,#e0e0e0)] rounded-full px-3 py-1"
                >
                  {product.category.name}
                </Link>
              </div>

              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-semibold text-foreground">
                  {Number(currentPrice).toLocaleString('fr-FR')} FCFA
                </span>
                {originalPrice != null && (
                  <span className="text-base text-body line-through">
                    {Number(originalPrice).toLocaleString('fr-FR')} FCFA
                  </span>
                )}
              </div>

              {!isBlankRichText(product.description) && (
                <RichText html={product.description} className="text-sm text-body leading-relaxed" />
              )}

              {/* ── Variants (VARIABLE product only) ── */}
              {!isSimpleProduct && attributeGroups && (
                <div className="space-y-4 pt-1">
                  {Object.entries(attributeGroups).map(([attributeName, values]) => (
                    <div key={attributeName}>
                      <p className="text-sm font-medium mb-2.5">
                        {attributeName} :{' '}
                        <span className="text-primary font-semibold">
                          {selectedAttrs[attributeName] || 'Sélectionnez'}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {values.map((value) => {
                          const candidate = findVariantByAttrs({ ...selectedAttrs, [attributeName]: value });
                          const isSelected = selectedAttrs[attributeName] === value;
                          const hasStock = candidate ? candidate.stock > 0 : false;
                          const inCart = candidate && cartRestored ? isInCart(product.pkId, candidate.pkId) : false;
                          const cartQty = candidate ? getItemQuantity(product.pkId, candidate.pkId) : 0;

                          return (
                            <button
                              key={value}
                              onClick={() => candidate && hasStock && setSelectedVariant(candidate)}
                              disabled={!hasStock}
                              className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors relative ${
                                isSelected
                                  ? 'bg-action text-on-action border-action'
                                  : hasStock
                                  ? 'border-[var(--line,#e0e0e0)] text-body hover:border-primary'
                                  : 'border-[var(--line,#e0e0e0)] text-body/40 line-through cursor-not-allowed'
                              }`}
                            >
                              {value}
                              {inCart && !isSelected && (
                                <span className="absolute -top-2 -right-2 w-5 h-5 bg-action text-on-action text-[10px] rounded-full flex items-center justify-center">
                                  {cartQty}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ── Quantity + Add to Cart ── */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <QuantityStepper
                  value={quantity}
                  onChange={handleQuantityChange}
                  min={1}
                  max={selectedVariant?.stock ?? product.stock ?? 99}
                  size="lg"
                />

                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={!inStock || isAddingItem || isValidatingStock}
                  className="h-12 sm:flex-1 rounded-md font-medium text-sm flex items-center justify-center gap-2 transition-all relative bg-action hover:bg-action-dark text-on-action disabled:opacity-60"
                >
                  {isAddingItem ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Ajout en cours...
                    </>
                  ) : isValidatingStock ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Synchronisation...
                    </>
                  ) : inStock ? (
                    <>
                      <ShoppingBag className="w-4 h-4" />
                      {itemInCart ? 'Ajouter à nouveau' : 'Ajouter au panier'}
                      {itemInCart && (
                        <span className="ml-1 px-1.5 py-0.5 bg-white/20 rounded-full text-xs">
                          {currentQuantityInCart}
                        </span>
                      )}
                    </>
                  ) : (
                    'Rupture de stock'
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!inStock || isAddingItem || isValidatingStock}
                className="w-full h-12 rounded-md font-medium text-sm border border-primary text-primary hover:bg-action hover:text-on-action transition-colors disabled:opacity-60"
              >
                Acheter maintenant
              </button>

              {/* Stock status */}
              <div className="flex items-center gap-2 text-sm">
                {inStock ? (
                  <>
                    <Check className="w-4 h-4 text-green-600 shrink-0" />
                    <span className="text-green-600 font-medium">
                      En stock
                      {selectedVariant?.stock != null && ` — ${selectedVariant.stock} disponible${selectedVariant.stock > 1 ? 's' : ''}`}
                    </span>
                    {itemInCart && <span className="text-body">• {currentQuantityInCart} dans votre panier</span>}
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-discount shrink-0" />
                    <span className="text-danger font-medium">Rupture de stock</span>
                  </>
                )}
              </div>

              {/* Aucune promesse sur la livraison, les retours ou le
                  support : chaque boutique fixe ses règles (frais de
                  livraison : catalog/services/shipping.py). */}
              <p className="flex items-center gap-2 pt-4 border-t border-[var(--line,#e0e0e0)] text-xs text-body">
                <Shield className="w-4 h-4 text-primary shrink-0" />
                Paiement sécurisé : Wave ou à la livraison
              </p>

              {/* ── Tabs ── */}
              <div className="pt-5 border-t border-[var(--line,#e0e0e0)]">
                <div className="flex gap-6 border-b border-[var(--line,#e0e0e0)] mb-0">
                  {(['details', 'ingredients'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`pb-3 text-sm font-medium transition-colors relative ${
                        activeTab === tab ? 'text-foreground' : 'text-body hover:text-foreground'
                      }`}
                    >
                      {tab === 'details' ? 'Détails' : 'Ingrédients'}
                      {activeTab === tab && (
                        <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground" />
                      )}
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.15 }}
                    className="py-5"
                  >
                    {activeTab === 'details' && (
                      <div className="space-y-5">
                        {isBlankRichText(product.description) ? (
                          <p className="text-sm text-body leading-relaxed">Aucune description disponible.</p>
                        ) : (
                          <RichText html={product.description} className="text-sm text-body leading-relaxed" />
                        )}
                        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                          {[
                            { label: 'Catégorie', value: product.category.name },
                            product.vendor && { label: 'Vendu par', value: product.vendor.name },
                            selectedVariant?.sku && { label: 'SKU', value: selectedVariant.sku },
                            selectedVariant != null && { label: 'Stock', value: `${selectedVariant.stock} unités` },
                            { label: 'Type', value: product.product_type === 'SIMPLE' ? 'Produit simple' : 'Produit à variantes' },
                            itemInCart && { label: 'Dans votre panier', value: `${currentQuantityInCart} unité${currentQuantityInCart > 1 ? 's' : ''}` },
                          ]
                            .filter((item): item is { label: string; value: string } => Boolean(item))
                            .map((item) => (
                              <div key={item.label} className="text-sm">
                                <dt className="text-body mb-0.5">{item.label}</dt>
                                <dd className="font-medium">{item.value}</dd>
                              </div>
                            ))}
                        </dl>
                      </div>
                    )}

                    {activeTab === 'ingredients' && (
                      <p className="text-sm text-body leading-relaxed">
                        {product.ingredients || 'Les ingrédients ne sont pas disponibles pour ce produit.'}
                      </p>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        <ProductVideos
          videos={product.videos || []}
          poster={allImages[0] ? getValidImageUrl(allImages[0]) : undefined}
          productName={product.name}
        />

        <SimilarProducts categorySlug={product.category.slug} excludePkId={product.pkId} />

        {/* ── Mobile sticky CTA ── */}
        {isMobile && (
          <div className="fixed bottom-0 left-0 right-0 px-4 py-3 bg-background/95 backdrop-blur-sm border-t border-[var(--line,#e0e0e0)] z-40 shadow-lg">
            <div className="flex items-center gap-3 max-w-lg mx-auto">
              <div className="flex-1 min-w-0">
                <p className="text-xs text-body truncate">
                  {selectedVariant?.attribute_values?.length
                    ? selectedVariant.attribute_values.map((av) => av.value).join(' / ')
                    : product.name}
                </p>
                <p className="text-base font-semibold leading-tight">
                  {Number(currentPrice).toLocaleString('fr-FR')} FCFA
                </p>
                {itemInCart && <p className="text-xs text-primary">{currentQuantityInCart} dans le panier</p>}
              </div>
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!inStock || isAddingItem || isValidatingStock}
                className="shrink-0 h-11 px-4 rounded-md bg-action hover:bg-action-dark text-on-action text-sm font-medium flex items-center gap-2 disabled:opacity-60"
              >
                {isAddingItem ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isValidatingStock ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <ShoppingBag className="w-4 h-4" />
                )}
                {isAddingItem ? 'Ajout...' : isValidatingStock ? 'Sync...' : inStock ? 'Ajouter' : 'Rupture'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Toasts ── */}
      <CartToast show={showSuccessToast} productName={lastAddedItem} onClose={() => setShowSuccessToast(false)} />
      <ErrorToast message={cartError} onClose={() => {}} />
      <StockWarningToast show={showStockWarning} message={stockWarningMessage} />
      <ShareToast show={showShareToast} />
    </>
  );
};

export default ProductDetailsView;
