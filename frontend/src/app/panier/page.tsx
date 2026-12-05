// app/panier/page.tsx
'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, ShoppingBag, ArrowLeft, ChevronRight,
  Loader2, Package, AlertCircle,
} from 'lucide-react';
import QuantityStepper from '@/src/components/ui/QuantityStepper';
import PaymentTrustBadges from '@/src/components/PaymentTrustBadges';
import CartCrossSell from '@/src/components/panier/CartCrossSell';
import { useCart } from '@/src/hooks/useCart';
import { useSiteHref } from '@/src/components/boutique/ShopSiteContext';
import { useShippingEstimate } from '@/src/hooks/useShippingEstimate';
import type { CartItem } from '@/src/store/slices/cartSlice';
import Image from 'next/image';
import Link from 'next/link';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const getImg = (url: string | null | undefined): string | null => {
  if (!url) return null;
  const clean = url.replace('/media/media/', '/media/');
  if (clean.startsWith('http')) return clean;
  const base = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace('/api', '');
  return clean.startsWith('/') ? `${base}${clean}` : `${base}/${clean}`;
};

const fmt = (v: string | number) =>
  parseFloat(String(v)).toLocaleString('fr-FR');

// ─── CartItemRow ──────────────────────────────────────────────────────────────

function CartItemRow({ item }: { item: CartItem }) {
  const { updateQuantity, removeFromCart } = useCart();
  const siteHref = useSiteHref();
  const [isRemoving, setIsRemoving] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const maxQty = item.max_stock || 999;

  const handleQuantityChange = async (newQuantity: number) => {
    if (newQuantity < 1 || newQuantity > maxQty) return;
    setIsUpdating(true);
    // Optimistic update — stock validation happens in the background via
    // the hook; if it fails, the hook reverts the change and surfaces an error.
    updateQuantity(item.product_id, item.variant_id, newQuantity);
    setIsUpdating(false);
  };

  const handleRemove = () => {
    setIsRemoving(true);
    removeFromCart(item.product_id, item.variant_id);
    setIsRemoving(false);
  };

  const image = getImg(item.image);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -32, transition: { duration: 0.18 } }}
      transition={{ duration: 0.2 }}
      className="flex items-start gap-3 md:gap-4 py-5 border-t border-[#e0e0e0] first:border-t-0"
    >
      {/* Circular remove button — first element, matching the template */}
      <button
        onClick={handleRemove}
        disabled={isRemoving}
        aria-label="Supprimer l'article"
        className="shrink-0 mt-1 w-6 h-6 rounded-full border border-[#e0e0e0] flex items-center justify-center
                   text-discount hover:bg-discount hover:text-white hover:border-discount transition-colors disabled:opacity-40"
      >
        {isRemoving ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3.5 h-3.5" />}
      </button>

      {/* Thumbnail */}
      <Link href={siteHref(`/produits/${item.slug}`)} className="shrink-0">
        <div className="relative w-20 h-20 md:w-24 md:h-24 rounded-lg overflow-hidden bg-[#f8f8f8] border border-[#e0e0e0]">
          {image ? (
            <Image src={image} alt={item.name} fill sizes="96px" unoptimized className="object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package className="w-8 h-8 text-body/30" />
            </div>
          )}
        </div>
      </Link>

      {/* Details */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <Link
              href={siteHref(`/produits/${item.slug}`)}
              className="font-medium text-sm md:text-base text-foreground hover:text-primary transition-colors line-clamp-2 leading-snug"
            >
              {item.name}
            </Link>
            {item.variant_display && (
              <p className="text-xs text-body mt-1">{item.variant_display}</p>
            )}
            <p className="text-sm text-body mt-1.5">{fmt(item.price)} FCFA</p>
          </div>
          <span className="text-sm font-semibold text-foreground whitespace-nowrap">
            {fmt(item.price * item.quantity)} FCFA
          </span>
        </div>

        <div className="mt-3">
          <QuantityStepper
            value={item.quantity}
            onChange={handleQuantityChange}
            min={1}
            max={maxQty}
            disabled={isUpdating || isRemoving}
          />
        </div>
      </div>
    </motion.div>
  );
}

// ─── Order Summary ("Totaux du panier") ────────────────────────────────────────

function OrderSummary() {
  const { items, subtotal, itemCount } = useCart();
  const siteHref = useSiteHref();
  // No quartier yet at this step (chosen on /commander) — this is a
  // preliminary estimate; the vendor's own config still resolves it
  // whenever it doesn't depend on the zone (a shop-wide default, or "à
  // discuter" for an unconfigured/multi-vendor cart either way).
  const { fee: shipping, toBeDiscussed, loading: shippingLoading } = useShippingEstimate(
    items.map((item) => ({ product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity })),
    '',
  );
  const total = subtotal + (toBeDiscussed ? 0 : shipping);
  const THRESHOLD = 50_000;
  const remaining = Math.max(0, THRESHOLD - subtotal);
  const progress = Math.min((subtotal / THRESHOLD) * 100, 100);

  return (
    <div className="border border-[#e0e0e0] rounded-[5px] p-5 md:p-6 space-y-5 lg:sticky lg:top-6">
      <h2 className="text-lg font-bold text-foreground">Totaux du panier</h2>

      {/* Free-shipping progress */}
      <div className="bg-[#f8f8f8] rounded-[5px] p-3.5 space-y-2">
        {remaining > 0 ? (
          <p className="text-xs text-body">
            Plus que{' '}
            <span className="font-semibold text-foreground">{fmt(remaining)} FCFA</span>{' '}
            pour la livraison gratuite 🚚
          </p>
        ) : (
          <p className="text-xs font-semibold text-[#2a7a25]">
            ✓ Livraison gratuite débloquée !
          </p>
        )}
        <div className="h-1.5 bg-[#e0e0e0] rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-primary rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </div>
      </div>

      {/* Lines */}
      <div className="space-y-3">
        <div className="flex justify-between text-sm">
          <span className="text-body">
            Sous-total ({itemCount} article{itemCount > 1 ? 's' : ''})
          </span>
          <span className="font-medium">{fmt(subtotal)} FCFA</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-body">Livraison</span>
          <span className={shipping === 0 && !toBeDiscussed ? 'text-[#2a7a25] font-medium' : 'font-medium'}>
            {shippingLoading
              ? '…'
              : toBeDiscussed
                ? 'À discuter avec le livreur'
                : shipping === 0 ? 'Gratuite' : `${fmt(shipping)} FCFA`}
          </span>
        </div>
        <div className="pt-3 border-t border-[#e0e0e0] flex justify-between items-baseline">
          <span className="font-semibold">Total TTC</span>
          <span className="text-xl font-bold">{fmt(total)} FCFA</span>
        </div>
      </div>

      <Link
        href={siteHref('/commander')}
        className="flex items-center justify-center gap-2 w-full h-14 bg-primary hover:bg-primary-dark transition-colors text-white text-base font-semibold rounded-[5px]"
      >
        Passer la commande
        <ChevronRight className="w-4 h-4" />
      </Link>

      <PaymentTrustBadges />
    </div>
  );
}

// ─── Cart Page ────────────────────────────────────────────────────────────────

export default function CartPage() {
  const { items, itemCount, error, clearCart, isValidatingStock } = useCart();
  const siteHref = useSiteHref();

  const [confirmClear, setConfirmClear] = useState(false);

  const handleClearCart = () => {
    clearCart();
    setConfirmClear(false);
  };

  // ── Empty cart ─────────────────────────────────────────────────────────────
  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-white">
        <div className="site-container px-4 py-20 max-w-lg mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="w-24 h-24 bg-[#f8f8f8] rounded-full flex items-center justify-center mx-auto">
              <ShoppingBag className="w-10 h-10 text-body/40" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground mb-2">
                Votre panier est vide
              </h1>
              <p className="text-sm text-body">
                Découvrez nos produits et ajoutez vos favoris.
              </p>
            </div>
            <Link
              href={siteHref('/boutique')}
              className="inline-flex items-center gap-2 bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-3 rounded-[5px]"
            >
              <ArrowLeft className="w-4 h-4" />
              Continuer mes achats
            </Link>
          </motion.div>
        </div>
      </div>
    );
  }

  // ── Filled cart ────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-white">
      {/* Breadcrumb hero */}
      <div className="bg-[#f8f8f8] border-b border-[#eee]">
        <div className="site-container px-4 py-6">
          <nav className="text-sm text-body flex items-center gap-2 mb-2">
            <Link href={siteHref('/')} className="hover:text-primary transition-colors">Accueil</Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-foreground">Panier</span>
          </nav>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Panier</h1>
        </div>
      </div>

      <div className="site-container px-4 py-8">
        {/* Header row */}
        <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
          <p className="text-sm text-body">
            {itemCount} article{itemCount > 1 ? 's' : ''}
          </p>

          <div className="flex items-center gap-4">
            <Link
              href={siteHref('/boutique')}
              className="text-sm text-body hover:text-primary transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Continuer les achats
            </Link>

            {!confirmClear ? (
              <button
                onClick={() => setConfirmClear(true)}
                className="text-xs text-body hover:text-discount transition-colors"
              >
                Vider le panier
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs border border-discount/30 rounded-[5px] px-3 py-1.5">
                <span className="text-body">Confirmer ?</span>
                <button onClick={handleClearCart} className="text-discount font-semibold hover:underline">
                  Oui
                </button>
                <span className="text-body/40">·</span>
                <button onClick={() => setConfirmClear(false)} className="text-body hover:underline">
                  Non
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-5 px-4 py-3 bg-discount/10 text-discount rounded-[5px] text-sm font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{error}</span>
          </div>
        )}

        {/* Stock validation in progress banner */}
        {isValidatingStock && (
          <div className="mb-5 px-4 py-3 bg-[#f8f8f8] border border-[#e0e0e0] text-body rounded-[5px] text-sm font-medium flex items-center gap-2">
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
            <span className="flex-1">Vérification des stocks en cours...</span>
          </div>
        )}

        {/* Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Items */}
          <div className="lg:col-span-2">
            <div className="border border-[#e0e0e0] rounded-[5px] px-4 md:px-6">
              <AnimatePresence initial={false}>
                {items.map((item) => (
                  <CartItemRow key={`${item.product_id}-${item.variant_id}`} item={item} />
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Summary */}
          <div className="lg:col-span-1">
            <OrderSummary />
          </div>
        </div>

        <CartCrossSell excludePkIds={items.map((item) => item.product_id)} />
      </div>
    </div>
  );
}
