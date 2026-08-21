// app/commander/page.tsx
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Loader2, AlertCircle,
  CreditCard, Smartphone, X, CheckCircle
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import Select from '@/src/components/ui/select';
import { useCart } from '@/src/hooks/useCart';
import { DAKAR_QUARTIERS } from '@/src/data/dakarQuartiers';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';

// ─── Payment Modal ───────────────────────────────────────────────────────────

function PaymentModal({ 
  isOpen, 
  onClose, 
  onSubmit, 
  isSubmitting 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  onSubmit: (method: string) => void; 
  isSubmitting: boolean;
}) {
  const [selectedMethod, setSelectedMethod] = useState<string>('CASH');

  const paymentMethods = [
    { 
      id: 'CASH', 
      name: 'Paiement à la livraison', 
      icon: CreditCard, 
      available: true,
      description: 'Payez en espèces à la réception'
    },
    { 
      id: 'ORANGE_MONEY', 
      name: 'Orange Money', 
      icon: Smartphone, 
      available: true,
      description: 'Paiement mobile Orange Money'
    },
    { 
      id: 'WAVE', 
      name: 'Wave', 
      icon: Smartphone, 
      available: false,
      description: 'Bientôt disponible'
    },
    { 
      id: 'FREEMONEY', 
      name: 'Free Money', 
      icon: Smartphone, 
      available: false,
      description: 'Bientôt disponible'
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
          className="relative bg-background rounded-2xl max-w-md w-full p-6 shadow-xl"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Mode de paiement</h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-muted rounded-full transition-colors"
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
                      ? 'opacity-50 cursor-not-allowed bg-muted/30' 
                      : isSelected
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="w-5 h-5 text-muted-foreground" />
                    <div className="flex-1">
                      <p className="font-medium">{method.name}</p>
                      <p className="text-xs text-muted-foreground">{method.description}</p>
                    </div>
                    {isSelected && (
                      <CheckCircle className="w-5 h-5 text-primary" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <Button
            onClick={() => onSubmit(selectedMethod)}
            disabled={isSubmitting}
            className="w-full h-12 text-base font-semibold"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Traitement...
              </>
            ) : (
              'Confirmer la commande'
            )}
          </Button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function CheckoutPage() {
  const router = useRouter();
  const { items, total, clearCart } = useCart();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [quartier, setQuartier] = useState('');
  const [address, setAddress] = useState('');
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
      router.push('/panier');
    }
  }, [items.length, router]);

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
      newErrors.quartier = 'Le quartier est requis';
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
  console.log('Submitting order with payment method:', paymentMethod);

  try {
    // Change this line - use /api/orders/ not /api/orders/create/
    const response = await fetch(`${API_URL}/orders/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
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
        shipping_city: 'Dakar',
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      // Better error handling - show detailed error
      throw new Error(data.error || data.details?.join(', ') || 'Erreur lors de la création de la commande');
    }

    // Success - clear cart and redirect
    orderCompletedRef.current = true;
    clearCart();
    router.push(`/commande/succes?order_number=${data.order_number}`);
    
  } catch (err) {
    // Show user-friendly error
    setError(err instanceof Error ? err.message : 'Une erreur est survenue');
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
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8 max-w-md">
          
          {/* Back button */}
          <Link
            href="/panier"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground 
                     hover:text-foreground transition-colors mb-6"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au panier
          </Link>

          {/* Header */}
          <h1 className="font-serif text-2xl font-semibold mb-2">
            Finaliser la commande
          </h1>
          <p className="text-sm text-muted-foreground mb-8">
            Total à payer: <span className="font-bold text-foreground">{total.toLocaleString('fr-FR')} FCFA</span>
          </p>

          {/* Error message */}
          {error && (
            <div className="mb-6 px-4 py-3 bg-discount/10 text-discount rounded-xl
                          text-sm font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Simple form */}
          <div className="space-y-4">
            {/* Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-medium mb-1.5">
                Nom complet <span className="text-discount">*</span>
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
                className={`w-full px-4 py-3 bg-white border rounded-xl
                         focus:outline-none focus:ring-2 focus:ring-primary/20
                         transition-all ${
                  errors.name ? 'border-discount' : 'border-[#e0e0e0]'
                }`}
              />
              {errors.name && (
                <p className="text-xs text-discount mt-1.5">{errors.name}</p>
              )}
            </div>

            {/* Phone */}
            <div>
              <label htmlFor="phone" className="block text-sm font-medium mb-1.5">
                Téléphone <span className="text-discount">*</span>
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
                className={`w-full px-4 py-3 bg-white border rounded-xl
                         focus:outline-none focus:ring-2 focus:ring-primary/20
                         transition-all ${
                  errors.phone ? 'border-discount' : 'border-[#e0e0e0]'
                }`}
              />
              {errors.phone && (
                <p className="text-xs text-discount mt-1.5">{errors.phone}</p>
              )}
              <p className="text-xs text-body mt-1.5">
                Format: 771234567 (77, 78, 76, 70, 75, 33)
              </p>
            </div>

            {/* Quartier */}
            <div>
              <label htmlFor="quartier" className="block text-sm font-medium mb-1.5">
                Quartier <span className="text-discount">*</span>
              </label>
              <Select
                id="quartier"
                value={quartier}
                onChange={(e) => {
                  setQuartier(e.target.value);
                  if (errors.quartier) setErrors({ ...errors, quartier: undefined });
                }}
                className={errors.quartier ? 'border-discount' : ''}
              >
                <option value="">Sélectionner votre quartier...</option>
                {DAKAR_QUARTIERS.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </Select>
              {errors.quartier && (
                <p className="text-xs text-discount mt-1.5">{errors.quartier}</p>
              )}
            </div>

            {/* Address */}
            <div>
              <label htmlFor="address" className="block text-sm font-medium mb-1.5">
                Adresse de livraison <span className="text-discount">*</span>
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
                className={`w-full px-4 py-3 bg-white border rounded-xl resize-none
                         focus:outline-none focus:ring-2 focus:ring-primary/20
                         transition-all ${
                  errors.address ? 'border-discount' : 'border-[#e0e0e0]'
                }`}
              />
              {errors.address && (
                <p className="text-xs text-discount mt-1.5">{errors.address}</p>
              )}
              <p className="text-xs text-body mt-1.5">
                Soyez précis pour faciliter la livraison (quartier, points de repère...)
              </p>
            </div>

            {/* Continue button */}
            <Button
              onClick={handleContinue}
              size="lg"
              className="w-full h-12 text-base font-semibold mt-4"
            >
              Continuer
            </Button>
          </div>

          {/* Simple order summary */}
          <div className="mt-8 p-4 bg-muted/30 rounded-xl">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-muted-foreground">Sous-total</span>
              <span>{(total - (total > 50000 ? 0 : 2500)).toLocaleString('fr-FR')} FCFA</span>
            </div>
            <div className="flex justify-between text-sm mb-3">
              <span className="text-muted-foreground">Livraison</span>
              <span>{total > 50000 ? 'Gratuite' : '2 500 FCFA'}</span>
            </div>
            <div className="flex justify-between font-semibold pt-3 border-t border-border">
              <span>Total</span>
              <span className="text-primary">{total.toLocaleString('fr-FR')} FCFA</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      <PaymentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleSubmitOrder}
        isSubmitting={isSubmitting}
      />
    </>
  );
}