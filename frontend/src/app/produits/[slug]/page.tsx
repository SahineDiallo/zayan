// app/produit/[slug]/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Heart, ChevronLeft, ChevronRight, Minus, Plus,
  Check, Truck, RotateCcw, Shield, Loader2, ShoppingBag, AlertCircle, RefreshCw
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { useIsMobile } from '@/src/hooks/use-mobile';
import { useProductDetails } from '@/src/hooks/useProductDetails';
import { useCart } from '@/src/hooks/useCart';
import Image from 'next/image';
import Link from 'next/link';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProductVariant {
  pkId: string;
  sku: string;
  price: string;
  promo_price: string | null;
  stock: number;
  size: string | null;
  color: string | null;
  image: string | null;
}

interface VariantGroups {
  sizes: string[];
  colors: string[];
}

// ─── Toasts ───────────────────────────────────────────────────────────────────

const CartToast = ({
  show,
  productName,
  onClose,
}: {
  show: boolean;
  productName: string | null;
  onClose: () => void;
}) => (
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
          href="/panier"
          onClick={onClose}
          className="text-sm font-semibold underline underline-offset-2 hover:opacity-80 ml-1"
        >
          Voir le panier
        </Link>
      </motion.div>
    )}
  </AnimatePresence>
);

const ErrorToast = ({ 
  message, 
  onClose 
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
        className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-destructive text-destructive-foreground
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
  onClose
}: {
  show: boolean;
  message: string;
  onClose: () => void;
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

const ProductDetailsPage = () => {
  const params = useParams();
  const slug = params.slug as string;
  const isMobile = useIsMobile();
  
  // Use our new useCart hook
  const { 
    addToCart, 
    isAddingItem, 
    isInCart, 
    getItemQuantity,
    error: cartError,
    lastAddedItem,
    isSyncing 
  } = useCart();

  const { product, isLoading, error } = useProductDetails(slug);

  // Local state
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'ingredients'>('details');
  const [imageError, setImageError] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [showStockWarning, setShowStockWarning] = useState(false);
  const [stockWarningMessage, setStockWarningMessage] = useState('');

  // Set default variant when product loads
  useEffect(() => {
    if (product?.variants && product.variants.length > 0 && !selectedVariant) {
      const defaultVariant = product.variants.find((v) => v.stock > 0) || product.variants[0];
      setSelectedVariant(defaultVariant);
    }
  }, [product, selectedVariant]);

  // Show toast when item is added
  useEffect(() => {
    if (lastAddedItem) {
      setShowSuccessToast(true);
      const timer = setTimeout(() => {
        setShowSuccessToast(false);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [lastAddedItem]);

  // Auto-clear cart error
  useEffect(() => {
    if (cartError) {
      const timer = setTimeout(() => {
        // Clear error in cart slice
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [cartError]);

  // Check if current selection is in cart
  const currentQuantityInCart = selectedVariant 
    ? getItemQuantity(product?.pkId || '', selectedVariant.pkId)
    : 0;

  const getValidImageUrl = (url: string | null | undefined): string => {
    if (!url) return '/images/default-product.png';
    let cleanUrl = url.replace('/media/media/', '/media/');
    if (cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) return cleanUrl;
    const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace('/api', '');
    return cleanUrl.startsWith('/') ? `${backendUrl}${cleanUrl}` : `${backendUrl}/${cleanUrl}`;
  };

  const allImages = product
    ? [product.image, ...(product.variants?.map((v) => v.image).filter(Boolean) || [])]
        .filter((img, index, self) => img && self.indexOf(img) === index)
    : [];

  // Sync image with selected variant
  useEffect(() => {
    if (selectedVariant?.image && allImages.includes(selectedVariant.image)) {
      const idx = allImages.indexOf(selectedVariant.image);
      setSelectedImage(idx);
    }
  }, [selectedVariant, allImages]);

  const getVariantGroups = (): VariantGroups | null => {
    if (!product?.variants) return null;
    return {
      sizes: product.variants.some((v) => v.size)
        ? [...new Set(product.variants.map((v) => v.size).filter((s): s is string => Boolean(s)))]
        : [],
      colors: product.variants.some((v) => v.color)
        ? [...new Set(product.variants.map((v) => v.color).filter((c): c is string => Boolean(c)))]
        : [],
    };
  };

  const getVariantByAttributes = (
    size?: string | null, 
    color?: string | null
  ): ProductVariant | undefined => {
    if (!product?.variants) return undefined;
    return product.variants.find((v) => {
      if (size && color) return v.size === size && v.color === color;
      if (size) return v.size === size;
      if (color) return v.color === color;
      return false;
    });
  };

  const handleAddToCart = async () => {
    if (!product || !inStock) return;

    // Get max stock from selected variant or product
    const maxStock = selectedVariant?.stock || product.stock;
    
    // Check if quantity exceeds stock
    if (quantity > maxStock) {
      setStockWarningMessage(`Stock insuffisant. Maximum: ${maxStock}`);
      setShowStockWarning(true);
      setTimeout(() => setShowStockWarning(false), 4000);
      return;
    }

    const currentPrice = selectedVariant?.promo_price || selectedVariant?.price || product.min_price;
    const originalPrice = selectedVariant?.promo_price ? selectedVariant.price : null;

    console.log('🛒 Adding to cart:', {
      product_id: product.pkId,
      variant_id: selectedVariant?.pkId || null,
      quantity,
      name: product.name,
      price: currentPrice
    });

    // Add to cart with optimistic update + backend sync
    await addToCart({
      product_id: product.pkId,
      variant_id: selectedVariant?.pkId || null,
      quantity,
      name: product.name,
      slug: product.slug,
      max_stock: maxStock,
      price: parseFloat(String(currentPrice)),
      original_price: originalPrice ? parseFloat(String(originalPrice)) : null,
      image: selectedVariant?.image || product.image,
      variant_display: selectedVariant 
        ? [selectedVariant.size, selectedVariant.color].filter(Boolean).join(' - ')
        : undefined,
      sku: selectedVariant?.sku || product.sku,
      stock: maxStock, // Pass current stock as max_stock
    });
  };

  const handleQuantityChange = (newQuantity: number) => {
    const maxStock = selectedVariant?.stock || product?.stock || 99;
    setQuantity(Math.min(Math.max(1, newQuantity), maxStock));
  };

  // ─── Loading Skeleton ──────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
            <div className="lg:sticky lg:top-4 lg:self-start">
              <div className="flex gap-4">
                <div className="hidden lg:flex flex-col gap-3 w-20">
                  {[...Array(4)].map((_, i) => (
                    <div key={i} className="aspect-square bg-muted rounded-lg animate-pulse" />
                  ))}
                </div>
                <div className="flex-1 aspect-square bg-muted rounded-lg animate-pulse" />
              </div>
            </div>
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="h-4 bg-muted rounded w-1/4 animate-pulse" />
                <div className="h-8 bg-muted rounded w-3/4 animate-pulse" />
                <div className="h-4 bg-muted rounded w-1/3 animate-pulse" />
              </div>
              <div className="h-12 bg-muted rounded w-1/2 animate-pulse" />
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div 
                    key={i} 
                    className="h-4 bg-muted rounded animate-pulse" 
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
          <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">❌</span>
          </div>
          <h1 className="text-2xl font-semibold mb-2">Produit introuvable</h1>
          <p className="text-muted-foreground mb-6">
            Le produit que vous recherchez n'existe pas ou a été supprimé.
          </p>
          <Link href="/boutique">
            <Button>Retour à la boutique</Button>
          </Link>
        </div>
      </div>
    );
  }

  const isSimpleProduct = product.product_type === 'SIMPLE';
  const variantGroups = getVariantGroups();
  const currentPrice = selectedVariant?.promo_price || selectedVariant?.price || product.min_price;
  const originalPrice = selectedVariant?.promo_price ? selectedVariant.price : null;
  const inStock = selectedVariant 
    ? selectedVariant.stock > 0 
    : product.variants?.some((v) => v.stock > 0) ?? false;
  const discountPct = selectedVariant?.promo_price
    ? Math.round(
        ((parseFloat(selectedVariant.price) - parseFloat(selectedVariant.promo_price)) / 
        parseFloat(selectedVariant.price)) * 100
      )
    : 0;
  
  const itemInCart = selectedVariant 
    ? isInCart(product.pkId, selectedVariant.pkId)
    : false;

  return (
    <>
      <div className="min-h-screen bg-background">
        {/* Breadcrumb */}
        <div className="container mx-auto px-4 py-4">
          <nav className="text-sm text-muted-foreground flex items-center gap-2 flex-wrap">
            <Link href="/" className="hover:text-foreground transition-colors">Accueil</Link>
            <span>/</span>
            <Link href="/boutique" className="hover:text-foreground transition-colors">Boutique</Link>
            <span>/</span>
            <Link 
              href={`/boutique?categories=${product.category.slug}`} 
              className="hover:text-foreground transition-colors"
            >
              {product.category.name}
            </Link>
            <span>/</span>
            <span className="text-foreground line-clamp-1">{product.name}</span>
          </nav>
        </div>

        <div className="container mx-auto px-4 pb-24 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">

            {/* ── Image Gallery ── */}
            <div className="lg:sticky lg:top-6 lg:self-start" style={{ height: 'fit-content' }}>
              <div className="flex gap-4">
                {/* Thumbnails – desktop left column */}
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
                            : 'border-border hover:border-foreground/40'
                        }`}
                      >
                        <div className="relative w-full h-full bg-muted">
                          <Image 
                            src={getValidImageUrl(img)} 
                            alt="" 
                            fill 
                            sizes="76px" 
                            unoptimized 
                            className="object-cover" 
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Main Image */}
                <div className="flex-1 min-w-0">
                  <div className="relative aspect-square bg-muted rounded-xl overflow-hidden">
                    {imageLoading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-muted z-10">
                        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground/50" />
                      </div>
                    )}

                    <AnimatePresence mode="wait">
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
                            onError={() => { 
                              setImageError(true); 
                              setImageLoading(false); 
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-linear-to-br from-primary/5 to-accent/10">
                            <span className="text-6xl">📦</span>
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>

                    {/* Navigation */}
                    {allImages.length > 1 && (
                      <>
                        <button
                          onClick={() => { 
                            setSelectedImage(p => (p - 1 + allImages.length) % allImages.length); 
                            setImageLoading(true);
                            setImageError(false);
                          }}
                          className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-background/80 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-background transition-colors z-20 shadow-sm"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => { 
                            setSelectedImage(p => (p + 1) % allImages.length); 
                            setImageLoading(true);
                            setImageError(false);
                          }}
                          className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-background/80 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-background transition-colors z-20 shadow-sm"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}

                    {/* Mobile dots */}
                    {isMobile && allImages.length > 1 && (
                      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-20">
                        {allImages.map((_, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              setSelectedImage(idx);
                              setImageLoading(true);
                              setImageError(false);
                            }}
                            className={`w-2 h-2 rounded-full transition-all ${
                              idx === selectedImage ? 'bg-foreground w-4' : 'bg-foreground/30'
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    {/* Wishlist */}
                    <button
                      onClick={() => setIsWishlisted(w => !w)}
                      className="absolute top-4 right-4 w-9 h-9 bg-background/80 backdrop-blur-sm rounded-full flex items-center justify-center hover:bg-background transition-colors z-20 shadow-sm"
                    >
                      <Heart 
                        className={`w-4 h-4 transition-colors ${
                          isWishlisted ? 'fill-red-500 text-red-500' : 'text-foreground'
                        }`} 
                      />
                    </button>

                    {/* Badges */}
                    <div className="absolute top-4 left-4 flex flex-col gap-2 z-20">
                      {discountPct > 0 && (
                        <span className="bg-red-500 text-white px-2.5 py-1 rounded-full text-xs font-semibold">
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

                    {/* Sync indicator */}
                    {isSyncing && (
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
              {/* Brand & name */}
              <div>
                {product.fournisseur && (
                  <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2 font-medium">
                    {product.fournisseur.name}
                  </p>
                )}
                <h1 className="font-serif text-2xl lg:text-3xl font-medium text-foreground leading-snug mb-3">
                  {product.name}
                </h1>
                <Link
                  href={`/boutique?categories=${product.category.slug}`}
                  className="inline-flex items-center text-xs text-muted-foreground hover:text-primary transition-colors border border-border rounded-full px-3 py-1"
                >
                  {product.category.name}
                </Link>
              </div>

              {/* Price */}
              <div className="flex items-baseline gap-3">
                <span className="text-3xl font-semibold text-foreground">
                  {parseFloat(String(currentPrice)).toLocaleString('fr-FR')} FCFA
                </span>
                {originalPrice && (
                  <span className="text-base text-muted-foreground line-through">
                    {parseFloat(originalPrice).toLocaleString('fr-FR')} FCFA
                  </span>
                )}
              </div>

              {/* Description */}
              {product.description && (
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {product.description}
                </p>
              )}

              {/* ── Variants (VARIABLE product only) ── */}
              {!isSimpleProduct && product.variants && product.variants.length > 0 && (
                <div className="space-y-4 pt-1">
                  {/* Sizes */}
                  {variantGroups && variantGroups.sizes.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2.5">
                        Taille :{' '}
                        <span className="text-primary font-semibold">
                          {selectedVariant?.size || 'Sélectionnez'}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {variantGroups.sizes.map((size) => {
                          const variant = getVariantByAttributes(size, selectedVariant?.color);
                          const isSelected = selectedVariant?.size === size;
                          const hasStock = variant && variant.stock > 0;
                          const inCart = variant ? isInCart(product.pkId, variant.pkId) : false;
                          const cartQty = variant ? getItemQuantity(product.pkId, variant.pkId) : 0;
                          
                          return (
                            <button
                              key={size}
                              onClick={() => variant && hasStock && setSelectedVariant(variant)}
                              disabled={!hasStock}
                              className={`min-w-[3rem] px-4 py-2 rounded-lg border text-sm font-medium transition-all relative ${
                                isSelected
                                  ? 'border-foreground bg-foreground text-background shadow-sm'
                                  : hasStock
                                  ? 'border-border hover:border-foreground/60 bg-background'
                                  : 'border-border/50 text-muted-foreground/50 cursor-not-allowed line-through bg-muted/30'
                              }`}
                            >
                              {size}
                              {inCart && !isSelected && (
                                <span className="absolute -top-2 -right-2 w-5 h-5 bg-primary text-white text-xs rounded-full flex items-center justify-center">
                                  {cartQty}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Colors */}
                  {variantGroups && variantGroups.colors.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2.5">
                        Couleur :{' '}
                        <span className="text-primary font-semibold capitalize">
                          {selectedVariant?.color || 'Sélectionnez'}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {variantGroups.colors.map((color) => {
                          const variant = getVariantByAttributes(selectedVariant?.size, color);
                          const isSelected = selectedVariant?.color === color;
                          const hasStock = variant && variant.stock > 0;
                          const inCart = variant ? isInCart(product.pkId, variant.pkId) : false;
                          const cartQty = variant ? getItemQuantity(product.pkId, variant.pkId) : 0;
                          
                          return (
                            <button
                              key={color}
                              onClick={() => variant && hasStock && setSelectedVariant(variant)}
                              disabled={!hasStock}
                              className={`px-4 py-2 rounded-lg border text-sm font-medium transition-all capitalize relative ${
                                isSelected
                                  ? 'border-foreground bg-foreground text-background shadow-sm'
                                  : hasStock
                                  ? 'border-border hover:border-foreground/60 bg-background'
                                  : 'border-border/50 text-muted-foreground/50 cursor-not-allowed line-through bg-muted/30'
                              }`}
                            >
                              {color}
                              {inCart && !isSelected && (
                                <span className="absolute -top-2 -right-2 w-5 h-5 bg-primary text-white text-xs rounded-full flex items-center justify-center">
                                  {cartQty}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── Quantity + Add to Cart ── */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                {/* Quantity */}
                <div className="flex items-center border border-border rounded-xl overflow-hidden shrink-0">
                  <button
                    onClick={() => handleQuantityChange(quantity - 1)}
                    className="w-12 h-12 flex items-center justify-center hover:bg-muted transition-colors disabled:opacity-50"
                    aria-label="Diminuer"
                    disabled={quantity <= 1}
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center font-semibold text-sm">{quantity}</span>
                  <button
                    onClick={() => handleQuantityChange(quantity + 1)}
                    className="w-12 h-12 flex items-center justify-center hover:bg-muted transition-colors disabled:opacity-50"
                    aria-label="Augmenter"
                    disabled={quantity >= (selectedVariant?.stock || product.stock || 99)}
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Add to Cart */}
                <Button
                  size="lg"
                  onClick={handleAddToCart}
                  disabled={!inStock || isAddingItem || isSyncing}
                  className="flex-1 h-12 font-medium gap-2 transition-all relative"
                >
                  {isAddingItem ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Ajout en cours...
                    </>
                  ) : isSyncing ? (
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
                </Button>
              </div>

              {/* Stock status */}
              <div className="flex items-center gap-2 text-sm">
                {inStock ? (
                  <>
                    <Check className="w-4 h-4 text-green-600 shrink-0" />
                    <span className="text-green-600 font-medium">
                      En stock
                      {selectedVariant?.stock != null && 
                        ` — ${selectedVariant.stock} disponible${selectedVariant.stock > 1 ? 's' : ''}`
                      }
                    </span>
                    {itemInCart && (
                      <span className="text-muted-foreground">
                        • {currentQuantityInCart} dans votre panier
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-destructive shrink-0" />
                    <span className="text-destructive font-medium">Rupture de stock</span>
                  </>
                )}
              </div>

              {/* Shipping info */}
              <div className="space-y-2.5 pt-4 border-t border-border">
                {[
                  { icon: Truck, text: 'Livraison gratuite à partir de 50 000 FCFA' },
                  { icon: RotateCcw, text: 'Retours gratuits sous 30 jours' },
                  { icon: Shield, text: 'Paiement sécurisé' },
                ].map(({ icon: Icon, text }) => (
                  <div key={text} className="flex items-center gap-3 text-sm text-muted-foreground">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{text}</span>
                  </div>
                ))}
              </div>

              {/* ── Tabs ── */}
              <div className="pt-5 border-t border-border">
                <div className="flex gap-6 border-b border-border mb-0">
                  {(['details', 'ingredients'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`pb-3 text-sm font-medium transition-colors relative ${
                        activeTab === tab ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {tab === 'details' ? 'Détails' : 'Ingrédients'}
                      {activeTab === tab && (
                        <motion.div
                          layoutId="activeTab"
                          className="absolute bottom-0 left-0 right-0 h-0.5 bg-foreground"
                        />
                      )}
                    </button>
                  ))}
                </div>

                <AnimatePresence mode="wait">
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
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {product.description || 'Aucune description disponible.'}
                        </p>
                        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                          {[
                            { label: 'Catégorie', value: product.category.name },
                            product.fournisseur && { 
                              label: 'Fournisseur', 
                              value: product.fournisseur.name 
                            },
                            selectedVariant?.sku && { 
                              label: 'SKU', 
                              value: selectedVariant.sku 
                            },
                            selectedVariant != null && { 
                              label: 'Stock', 
                              value: `${selectedVariant.stock} unités` 
                            },
                            { 
                              label: 'Type', 
                              value: product.product_type === 'SIMPLE' 
                                ? 'Produit simple' 
                                : 'Produit à variantes' 
                            },
                            itemInCart && {
                              label: 'Dans votre panier',
                              value: `${currentQuantityInCart} unité${currentQuantityInCart > 1 ? 's' : ''}`
                            }
                          ]
                            .filter((item): item is { label: string; value: string } => Boolean(item))
                            .map((item) => (
                              <div key={item.label} className="text-sm">
                                <dt className="text-muted-foreground mb-0.5">{item.label}</dt>
                                <dd className="font-medium">{item.value}</dd>
                              </div>
                            ))}
                        </dl>
                      </div>
                    )}

                    {activeTab === 'ingredients' && (
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {product.ingredients || 'Les ingrédients ne sont pas disponibles pour ce produit.'}
                      </p>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* ── Mobile sticky CTA ── */}
        {isMobile && (
          <div className="fixed bottom-0 left-0 right-0 px-4 py-3 bg-background/95 backdrop-blur-sm border-t border-border z-40 shadow-lg">
            <div className="flex items-center gap-3 max-w-lg mx-auto">
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground truncate">
                  {selectedVariant?.size
                    ? `Taille: ${selectedVariant.size}`
                    : selectedVariant?.color
                    ? `Couleur: ${selectedVariant.color}`
                    : product.name}
                </p>
                <p className="text-base font-semibold leading-tight">
                  {parseFloat(String(currentPrice)).toLocaleString('fr-FR')} FCFA
                </p>
                {itemInCart && (
                  <p className="text-xs text-primary">
                    {currentQuantityInCart} dans le panier
                  </p>
                )}
              </div>
              <Button
                onClick={handleAddToCart}
                disabled={!inStock || isAddingItem || isSyncing}
                className="gap-2 shrink-0 h-11"
              >
                {isAddingItem ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isSyncing ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <ShoppingBag className="w-4 h-4" />
                )}
                {isAddingItem ? 'Ajout...' : isSyncing ? 'Sync...' : inStock ? 'Ajouter' : 'Rupture'}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── Toasts ── */}
      <CartToast
        show={showSuccessToast}
        productName={lastAddedItem}
        onClose={() => setShowSuccessToast(false)}
      />
      <ErrorToast
        message={cartError}
        onClose={() => {
          // Clear error in cart slice
        }}
      />
      <StockWarningToast
        show={showStockWarning}
        message={stockWarningMessage}
        onClose={() => setShowStockWarning(false)}
      />
    </>
  );
};

export default ProductDetailsPage;