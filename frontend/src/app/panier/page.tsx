// app/panier/page.tsx
'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Minus, Plus, Trash2, ShoppingBag, ArrowLeft,
  Loader2, Package, ChevronRight, AlertCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { useCart } from '@/src/hooks/useCart';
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

function CartItemRow({ item }: { item: any }) {
  const { updateQuantity, removeFromCart, isValidatingStock } = useCart();
  const [isRemoving, setIsRemoving] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const maxQty = item.max_stock || 999;

  const handleQuantityChange = async (newQuantity: number) => {
    if (newQuantity < 1 || newQuantity > maxQty) return;
    
    setIsUpdating(true);
    setUpdateError(null);
    
    // Optimistic update - UI updates immediately
    updateQuantity(item.product_id, item.variant_id, newQuantity);
    
    // Stock validation happens in the background via the hook
    // If it fails, the hook will revert the change and show an error
    setIsUpdating(false);
  };

  const handleRemove = () => {
    setIsRemoving(true);
    // Remove immediately - optimistic update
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
      className="flex gap-4 py-5 border-b border-border last:border-0"
    >
      {/* Thumbnail */}
      <Link href={`/produit/${item.slug}`} className="shrink-0">
        <div className="relative w-24 h-24 md:w-28 md:h-28 rounded-xl overflow-hidden bg-muted">
          {image ? (
            <Image
              src={image}
              alt={item.name}
              fill
              sizes="112px"
              unoptimized
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Package className="w-8 h-8 text-muted-foreground/30" />
            </div>
          )}
        </div>
      </Link>

      {/* Details */}
      <div className="flex-1 min-w-0 flex flex-col justify-between">
        <div>
          <Link
            href={`/produit/${item.slug}`}
            className="font-medium text-sm md:text-base text-foreground hover:text-primary
                       transition-colors line-clamp-2 leading-snug"
          >
            {item.name}
          </Link>
          {item.variant_display && (
            <p className="text-xs text-muted-foreground mt-1">{item.variant_display}</p>
          )}
          <p className="text-sm font-semibold text-foreground mt-1.5">
            {fmt(item.price)} FCFA / unité
          </p>
          {updateError && (
            <p className="text-xs text-destructive mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {updateError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
          {/* Qty controls */}
          <div className="flex items-center border border-border rounded-lg overflow-hidden">
            <button
              onClick={() => handleQuantityChange(item.quantity - 1)}
              disabled={isUpdating || isRemoving || item.quantity <= 1}
              aria-label="Diminuer la quantité"
              className="w-9 h-9 flex items-center justify-center hover:bg-muted
                         transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <span className="w-9 text-center text-sm font-semibold select-none">
              {item.quantity}
            </span>

            <button
              onClick={() => handleQuantityChange(item.quantity + 1)}
              disabled={isUpdating || isRemoving || item.quantity >= maxQty}
              aria-label="Augmenter la quantité"
              className="w-9 h-9 flex items-center justify-center hover:bg-muted
                         transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Line total + remove */}
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-foreground">
              {fmt(item.price * item.quantity)} FCFA
            </span>
            <button
              onClick={handleRemove}
              disabled={isRemoving}
              aria-label="Supprimer l'article"
              className="p-2 text-muted-foreground hover:text-destructive rounded-lg
                         hover:bg-destructive/10 transition-colors disabled:opacity-40"
            >
              {isRemoving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Order Summary ────────────────────────────────────────────────────────────

function OrderSummary() {
  const { items, subtotal, shipping, total, itemCount } = useCart();
  const THRESHOLD = 50_000;
  const remaining = Math.max(0, THRESHOLD - subtotal);
  const progress = Math.min((subtotal / THRESHOLD) * 100, 100);

  return (
    <div className="bg-muted/30 rounded-2xl p-6 space-y-5 sticky top-6">
      <h2 className="font-serif text-lg font-semibold">Récapitulatif</h2>

      {/* Free-shipping progress */}
      <div className="bg-background rounded-xl p-3.5 space-y-2">
        {remaining > 0 ? (
          <p className="text-xs text-muted-foreground">
            Plus que{' '}
            <span className="font-semibold text-foreground">{fmt(remaining)} FCFA</span>{' '}
            pour la livraison gratuite 🚚
          </p>
        ) : (
          <p className="text-xs font-semibold text-green-600">
            ✓ Livraison gratuite débloquée !
          </p>
        )}
        <div className="h-1.5 bg-border rounded-full overflow-hidden">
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
          <span className="text-muted-foreground">
            Sous-total ({itemCount} article{itemCount > 1 ? 's' : ''})
          </span>
          <span className="font-medium">{fmt(subtotal)} FCFA</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Livraison</span>
          <span className={shipping === 0 ? 'text-green-600 font-medium' : 'font-medium'}>
            {shipping === 0 ? 'Gratuite' : `${fmt(shipping)} FCFA`}
          </span>
        </div>
        <div className="pt-3 border-t border-border flex justify-between items-baseline">
          <span className="font-semibold">Total TTC</span>
          <span className="text-xl font-bold">{fmt(total)} FCFA</span>
        </div>
      </div>

      <Link href="/commander" className="block">
        <Button size="lg" className="w-full h-12 text-base font-semibold gap-2">
          Commander
          <ChevronRight className="w-4 h-4" />
        </Button>
      </Link>

      <p className="text-center text-xs text-muted-foreground">
        Paiement sécurisé · Retours gratuits sous 30 jours
      </p>
    </div>
  );
}

// ─── Cart Page ────────────────────────────────────────────────────────────────

export default function CartPage() {
  const { 
    items, 
    itemCount, 
    error, 
    clearCart,
    isValidatingStock
  } = useCart();

  const [confirmClear, setConfirmClear] = useState(false);

  const handleClearCart = () => {
    clearCart();
    setConfirmClear(false);
  };

  // ── Empty cart ─────────────────────────────────────────────────────────────
  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-20 max-w-lg text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="w-24 h-24 bg-muted rounded-full flex items-center justify-center mx-auto">
              <ShoppingBag className="w-10 h-10 text-muted-foreground/40" />
            </div>
            <div>
              <h1 className="font-serif text-2xl font-semibold mb-2">
                Votre panier est vide
              </h1>
              <p className="text-sm text-muted-foreground">
                Découvrez nos produits et ajoutez vos favoris.
              </p>
            </div>
            <Link href="/boutique">
              <Button size="lg" className="gap-2">
                <ArrowLeft className="w-4 h-4" />
                Continuer mes achats
              </Button>
            </Link>
          </motion.div>
        </div>
      </div>
    );
  }

  // ── Filled cart ────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-6xl">

        {/* Header */}
        <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
          <div>
            <h1 className="font-serif text-2xl md:text-3xl font-semibold">
              Mon Panier
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {itemCount} article{itemCount > 1 ? 's' : ''}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/boutique"
              className="text-sm text-muted-foreground hover:text-foreground
                         transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Continuer les achats
            </Link>

            {!confirmClear ? (
              <button
                onClick={() => setConfirmClear(true)}
                className="text-xs text-muted-foreground hover:text-destructive transition-colors"
              >
                Vider le panier
              </button>
            ) : (
              <div className="flex items-center gap-2 text-xs border border-destructive/30 rounded-lg px-3 py-1.5">
                <span className="text-muted-foreground">Confirmer ?</span>
                <button
                  onClick={handleClearCart}
                  className="text-destructive font-semibold hover:underline"
                >
                  Oui
                </button>
                <span className="text-muted-foreground/40">·</span>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="text-muted-foreground hover:underline"
                >
                  Non
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Error banner */}
        {error && (
          <div className="mb-5 px-4 py-3 bg-destructive/10 text-destructive rounded-xl
                          text-sm font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">{error}</span>
          </div>
        )}

        {/* Stock validation in progress banner */}
        {isValidatingStock && (
          <div className="mb-5 px-4 py-3 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl
                          text-sm font-medium flex items-center gap-2">
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
            <span className="flex-1">
              Vérification des stocks en cours...
            </span>
          </div>
        )}

        {/* Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Items */}
          <div className="lg:col-span-2">
            <div className="bg-background rounded-2xl border border-border px-4 md:px-6">
              <AnimatePresence initial={false}>
                {items.map((item) => (
                  <CartItemRow 
                    key={`${item.product_id}-${item.variant_id}`} 
                    item={item} 
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Summary */}
          <div className="lg:col-span-1">
            <OrderSummary />
          </div>
        </div>

      </div>
    </div>
  );
}