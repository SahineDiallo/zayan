// app/commander/page.tsx
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, ChevronRight, Loader2, AlertCircle,
  CreditCard, Smartphone, X, CheckCircle, Package,
} from 'lucide-react';
import Select from '@/src/components/ui/select';
import PaymentTrustBadges from '@/src/components/PaymentTrustBadges';
import { apiClient, ApiError } from '@/src/lib/apiClient';
import { useCart } from '@/src/hooks/useCart';
import { useShopSite, useSiteHref } from '@/src/components/boutique/ShopSiteContext';
import { useShippingEstimate, type ShippingEstimate } from '@/src/hooks/useShippingEstimate';
import { ALL_DELIVERY_PLACES, cityForZone } from '@/src/data/dakarQuartiers';
import Image from 'next/image';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';

const getImg = (url: string | null | undefined): string | null => {
  if (!url) return null;
  const clean = url.replace('/media/media/', '/media/');
  if (clean.startsWith('http')) return clean;
  const base = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').replace('/api', '');
  return clean.startsWith('/') ? `${base}${clean}` : `${base}/${clean}`;
};

const fmt = (v: string | number) => parseFloat(String(v)).toLocaleString('fr-FR');

// ─── Payment Modal ───────────────────────────────────────────────────────────

function PaymentModal({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  waveTotal,
  waveFee,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (method: string) => void;
  isSubmitting: boolean;
  waveTotal: number | null;
  waveFee: number | null;
}) {
  const [selectedMethod, setSelectedMethod] = useState<string>('WAVE');

  const paymentMethods = [
    {
      id: 'WAVE',
      name: 'Payer avec Wave',
      icon: Smartphone,
      available: true,
      description: waveTotal !== null
        ? `Vous payez ${fmt(waveTotal)} FCFA sur Wave${waveFee ? `, dont ${fmt(waveFee)} FCFA de frais de paiement` : ''}.`
        : 'Paiement sécurisé — redirection vers Wave'
    },
    {
      id: 'CASH',
      name: 'Paiement à la livraison',
      icon: CreditCard,
      available: true,
      description: 'Payez en espèces à la réception'
    },
  ];

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/50"
        />

        {/* Modal */}
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          className="relative bg-[var(--surface,#fff)] rounded-2xl max-w-md w-full p-6 shadow-xl"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Mode de paiement</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-[var(--surface-alt,#f8f8f8)] rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-3 mb-6">
            {paymentMethods.map((method) => {
              const Icon = method.icon;
              const isSelected = selectedMethod === method.id;

              return (
                <button
                  key={method.id}
                  onClick={() => method.available && setSelectedMethod(method.id)}
                  disabled={!method.available}
                  className={`w-full p-4 rounded-xl border-2 transition-all text-left ${
                    !method.available
                      ? 'opacity-50 cursor-not-allowed bg-[var(--surface-alt,#f8f8f8)]'
                      : isSelected
                        ? 'border-primary bg-primary/5'
                        : 'border-[var(--line,#e0e0e0)] hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-5 h-5 text-body" />
                    <div className="flex-1">
                      <p className="font-medium">{method.name}</p>
                      <p className="text-xs text-body">{method.description}</p>
                    </div>
                    {isSelected && (
                      <CheckCircle className="w-5 h-5 text-primary" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onSubmit(selectedMethod)}
            disabled={isSubmitting}
            className="w-full h-12 flex items-center justify-center bg-action hover:bg-action-dark transition-colors text-on-action text-base font-semibold rounded-[5px] disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Traitement...
              </>
            ) : (
              'Confirmer la commande'
            )}
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

// ─── Order Review (right column) ───────────────────────────────────────────────

function OrderReview({ estimate }: { estimate: ShippingEstimate }) {
  const { items, subtotal: cartSubtotal } = useCart();
  const { fee: shipping, toBeDiscussed, loading: shippingLoading, waveFee, waveTotal } = estimate;
  // Le prix qui compte est celui du serveur ; le panier local peut être périmé.
  const subtotal = estimate.subtotal ?? cartSubtotal;

  return (
    <div className="border border-[var(--line,#e0e0e0)] rounded-[5px] p-5 md:p-6 space-y-5 lg:sticky lg:top-6">
      <h2 className="text-lg font-bold text-foreground">Votre commande</h2>

      {/* Line items */}
      <ul className="divide-y divide-[var(--line,#f0f0f0)]">
        {items.map((item) => {
          const image = getImg(item.image);
          return (
            <li key={`${item.product_id}-${item.variant_id}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="relative w-12 h-12 shrink-0 rounded-[5px] overflow-hidden bg-[var(--surface-alt,#f8f8f8)] border border-[var(--line,#e0e0e0)]">
                {image ? (
                  <Image src={image} alt={item.name} fill sizes="48px" unoptimized className="object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package className="w-4 h-4 text-body/30" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-foreground line-clamp-1">
                  {item.name} <span className="text-body">× {item.quantity}</span>
                </p>
                {item.variant_display && (
                  <p className="text-xs text-body">{item.variant_display}</p>
                )}
              </div>
              <span className="text-sm font-medium text-foreground whitespace-nowrap">
                {fmt(item.price * item.quantity)} FCFA
              </span>
            </li>
          );
        })}
      </ul>

      {/* Totals — online payment covers the products; delivery is paid to the courier */}
      <div className="space-y-2.5 pt-1 border-t border-[var(--line,#e0e0e0)]">
        <div className="flex justify-between text-sm pt-3">
          <span className="text-body">Produits</span>
          <span className="font-medium">{fmt(subtotal)} FCFA</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-body">
            Livraison <span className="text-xs">(à régler au livreur)</span>
          </span>
          <span className={shipping === 0 && !toBeDiscussed ? 'text-[#2a7a25] font-medium in-data-[theme=THIOURAYE]:text-green-400' : 'font-medium'}>
            {shippingLoading
              ? '…'
              : toBeDiscussed
                ? 'À discuter avec le livreur'
                : shipping === 0 ? 'Gratuite' : `${fmt(shipping)} FCFA`}
          </span>
        </div>
        {waveFee !== null && waveFee > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-body">
              Frais de paiement Wave <span className="text-xs">(1 %)</span>
            </span>
            <span className="font-medium">{fmt(waveFee)} FCFA</span>
          </div>
        )}
        <div className="pt-3 border-t border-[var(--line,#e0e0e0)] flex justify-between items-baseline">
          <span className="font-semibold">À payer avec Wave</span>
          <span className="text-xl font-bold">{fmt(waveTotal ?? subtotal)} FCFA</span>
        </div>
        <p className="text-xs text-body">
          Ou paiement à la livraison : {fmt(subtotal)} FCFA de produits, sans frais.
        </p>
        {!shippingLoading && toBeDiscussed && (
          <p className="text-xs text-body">
            Le tarif de livraison n&rsquo;est pas encore fixé pour cette boutique — vous le convenez directement avec le livreur à la prise en charge.
          </p>
        )}
        {!shippingLoading && !toBeDiscussed && shipping > 0 && (
          <p className="text-xs text-body">
            Vous réglez {fmt(shipping)} FCFA de livraison directement au livreur à la réception.
          </p>
        )}
      </div>

      <PaymentTrustBadges />
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const router = useRouter();
  // Dans le site d'une boutique (ShopSiteContext), la commande et son suivi
  // y restent, et Wave y ramène le client après le paiement.
  const shopSite = useShopSite();
  const siteHref = useSiteHref();
  const cartHref = siteHref('/panier');
  const { items, total, clearCart } = useCart();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [quartier, setQuartier] = useState('');
  const estimate = useShippingEstimate(
    items.map((item) => ({ product_id: item.product_id, variant_id: item.variant_id, quantity: item.quantity })),
    quartier,
  );
  // Zones proposées : celles choisies par la boutique si elle en a, sinon
  // toutes. Une zone choisie avant que la liste arrive est retirée si la
  // boutique n'y livre pas.
  const zoneOptions = estimate.zones;
  useEffect(() => {
    if (zoneOptions && quartier && !zoneOptions.some((z) => z.name === quartier)) setQuartier('');
  }, [zoneOptions, quartier]);
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string; quartier?: string; address?: string }>({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // clearCart() after a successful order also empties `items`, which would
  // otherwise trip the "cart is empty, bounce to /panier" guard below and
  // race it against the redirect to the success page — every customer who
  // completed checkout landed back on their empty cart instead of their
  // order confirmation. This flag tells the guard the emptiness is expected.
  const orderCompletedRef = useRef(false);

  // Redirect if cart is empty
  useEffect(() => {
    if (items.length === 0 && !orderCompletedRef.current) {
      router.push(cartHref);
    }
  }, [items.length, router, cartHref]);

  const validatePhone = (phone: string): boolean => {
    const senegalRegex = /^(77|78|76|70|75|33)[0-9]{7}$/;
    return senegalRegex.test(phone.replace(/\s/g, ''));
  };

  const validateForm = (): boolean => {
    const newErrors: typeof errors = {};

    if (!name.trim()) {
      newErrors.name = 'Le nom est requis';
    }

    if (!phone.trim()) {
      newErrors.phone = 'Le téléphone est requis';
    } else if (!validatePhone(phone)) {
      newErrors.phone = 'Numéro invalide (ex: 771234567)';
    }

    if (!quartier) {
      newErrors.quartier = 'La zone de livraison est requise';
    }

    if (!address.trim()) {
      newErrors.address = 'L\'adresse de livraison est requise';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleContinue = () => {
    if (validateForm()) {
      setIsModalOpen(true);
    }
  };

  const handleSubmitOrder = async (paymentMethod: string) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const data = await apiClient.post<{ order_number: string }>('/orders/', {
        customer_name: name,
        customer_phone: phone,
        payment_method: paymentMethod,
        items: items.map(item => ({
          product_id: item.product_id,
          variant_id: item.variant_id,
          quantity: item.quantity,
          price: item.price
        })),
        total: total,
        shipping_address: address.trim(),
        shipping_quartier: quartier,
        shipping_city: cityForZone(quartier),
        notes: notes.trim(),
      });

      if (paymentMethod === 'WAVE') {
        // Order exists but is unpaid — start the Wave checkout and hand the
        // browser to Wave's hosted page (must be a top-level navigation).
        const { wave_launch_url } = await apiClient.post<{ wave_launch_url: string }>(
          '/checkout/wave/',
          // boutique : retour de Wave vers le site de la boutique (vérifié
          // par le serveur, voir catalog/wave_views.py).
          { order_number: data.order_number, boutique: shopSite?.slug },
        );
        orderCompletedRef.current = true;
        clearCart();
        window.location.href = wave_launch_url;
        return;
      }

      // Cash on delivery — order is confirmed immediately.
      orderCompletedRef.current = true;
      clearCart();
      router.push(siteHref(`/commande/succes?order_number=${data.order_number}`));

    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as { error?: string; details?: string[] } | undefined;
        setError(body?.error || body?.details?.join(', ') || 'Erreur lors de la création de la commande');
      } else {
        setError(err instanceof Error ? err.message : 'Une erreur est survenue');
      }
      console.error('Order error:', err);
    } finally {
      setIsSubmitting(false);
      setIsModalOpen(false);
    }
  };

  if (items.length === 0) {
    return null; // Will redirect
  }

  return (
    <>
      <div className="min-h-screen bg-[var(--surface,#fff)]">
        {/* Breadcrumb hero */}
        <div className="bg-[var(--surface-alt,#f8f8f8)] border-b border-[var(--line,#eee)]">
          <div className="site-container px-4 py-6">
            <nav className="text-sm text-body flex items-center gap-2 mb-2">
              <Link href={siteHref('/')} className="hover:text-primary transition-colors">Accueil</Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="text-foreground">Commande</span>
            </nav>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground">Finaliser la commande</h1>
          </div>
        </div>

        <div className="site-container px-4 py-8">
          <Link
            href={cartHref}
            className="inline-flex items-center gap-1.5 text-sm text-body hover:text-primary transition-colors mb-6"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au panier
          </Link>

          {/* Error message */}
          {error && (
            <div className="mb-6 px-4 py-3 bg-discount/10 text-danger rounded-xl
                          text-sm font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* 2-column: billing form (left) / order review (right) — stacks
              below lg, form first, matching the template's real breakpoint
              behavior (no accordion, plain document-order stack on mobile) */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8 items-start">
            {/* Form */}
            <div className="space-y-4">
              {/* Name */}
              <div>
                <label htmlFor="name" className="block text-sm font-medium mb-1.5">
                  Nom complet <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errors.name) setErrors({ ...errors, name: undefined });
                  }}
                  placeholder="Jean Dupont"
                  className={`w-full px-4 py-3 bg-[var(--surface,#fff)] border rounded-xl
                           focus:outline-none focus:ring-2 focus:ring-primary/20
                           transition-all ${
                    errors.name ? 'border-discount' : 'border-[var(--line,#e0e0e0)]'
                  }`}
                />
                {errors.name && (
                  <p className="text-xs text-danger mt-1.5">{errors.name}</p>
                )}
              </div>

              {/* Phone */}
              <div>
                <label htmlFor="phone" className="block text-sm font-medium mb-1.5">
                  Téléphone <span className="text-danger">*</span>
                </label>
                <input
                  type="tel"
                  id="phone"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) setErrors({ ...errors, phone: undefined });
                  }}
                  placeholder="771234567"
                  className={`w-full px-4 py-3 bg-[var(--surface,#fff)] border rounded-xl
                           focus:outline-none focus:ring-2 focus:ring-primary/20
                           transition-all ${
                    errors.phone ? 'border-discount' : 'border-[var(--line,#e0e0e0)]'
                  }`}
                />
                {errors.phone && (
                  <p className="text-xs text-danger mt-1.5">{errors.phone}</p>
                )}
                <p className="text-xs text-body mt-1.5">
                  Format: 771234567 (77, 78, 76, 70, 75, 33)
                </p>
              </div>

              {/* Zone de livraison */}
              <div>
                <label htmlFor="quartier" className="block text-sm font-medium mb-1.5">
                  Zone de livraison <span className="text-danger">*</span>
                </label>
                {zoneOptions && zoneOptions.length === 0 ? (
                  <p className="text-sm text-danger">
                    Les boutiques de votre panier ne livrent pas dans une même zone. Passez une commande
                    séparée pour chaque boutique.
                  </p>
                ) : (
                  <Select
                    id="quartier"
                    value={quartier}
                    onChange={(e) => {
                      setQuartier(e.target.value);
                      if (errors.quartier) setErrors({ ...errors, quartier: undefined });
                    }}
                    className={errors.quartier ? 'border-discount' : ''}
                  >
                    <option value="">Sélectionner votre quartier ou votre ville...</option>
                    {zoneOptions
                      ? zoneOptions.map((z) => (
                          <option key={z.name} value={z.name}>
                            {z.fee === null ? z.name : `${z.name} — livraison ${z.fee.toLocaleString('fr-FR')} FCFA`}
                          </option>
                        ))
                      : ALL_DELIVERY_PLACES.map((q) => (
                          <option key={q} value={q}>{q}</option>
                        ))}
                  </Select>
                )}
                {zoneOptions && zoneOptions.length > 0 && (
                  <p className="text-xs text-body mt-1.5">Seules les zones où la boutique livre sont proposées.</p>
                )}
                {errors.quartier && (
                  <p className="text-xs text-danger mt-1.5">{errors.quartier}</p>
                )}
              </div>

              {/* Address */}
              <div>
                <label htmlFor="address" className="block text-sm font-medium mb-1.5">
                  Adresse de livraison <span className="text-danger">*</span>
                </label>
                <textarea
                  id="address"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (errors.address) setErrors({ ...errors, address: undefined });
                  }}
                  placeholder="Rue, numéro de villa, point de repère..."
                  rows={3}
                  className={`w-full px-4 py-3 bg-[var(--surface,#fff)] border rounded-xl resize-none
                           focus:outline-none focus:ring-2 focus:ring-primary/20
                           transition-all ${
                    errors.address ? 'border-discount' : 'border-[var(--line,#e0e0e0)]'
                  }`}
                />
                {errors.address && (
                  <p className="text-xs text-danger mt-1.5">{errors.address}</p>
                )}
                <p className="text-xs text-body mt-1.5">
                  Soyez précis pour faciliter la livraison (quartier, points de repère...)
                </p>
              </div>

              {/* Order notes */}
              <div>
                <label htmlFor="notes" className="block text-sm font-medium mb-1.5">
                  Note de commande <span className="text-body font-normal">(optionnel)</span>
                </label>
                <textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes concernant votre commande, ex : consignes spéciales pour la livraison."
                  rows={2}
                  className="w-full px-4 py-3 bg-[var(--surface,#fff)] border border-[var(--line,#e0e0e0)] rounded-xl resize-none
                           focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                />
              </div>

              {/* Continue button */}
              <button
                type="button"
                onClick={handleContinue}
                className="w-full h-12 bg-action hover:bg-action-dark transition-colors text-on-action text-base font-semibold rounded-[5px] mt-4"
              >
                Continuer
              </button>
            </div>

            {/* Order review */}
            <OrderReview estimate={estimate} />
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      <PaymentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmitOrder}
        isSubmitting={isSubmitting}
        waveTotal={estimate.waveTotal}
        waveFee={estimate.waveFee}
      />
    </>
  );
}
