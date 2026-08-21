// app/commande/succes/page.tsx
'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle, Package, ArrowRight, Home } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';

interface OrderDetails {
  order_number: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_quartier: string;
  total: number;
  status: string;
  payment_method: string;
  created_at: string;
}

function SuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderNumber = searchParams.get('order_number');
  
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orderNumber) {
      router.push('/boutique');
      return;
    }

    // Fetch order details
    fetch(`${API_URL}/orders/${orderNumber}/`)
      .then(res => res.json())
      .then(data => {
        setOrder(data);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to load order:', err);
        setLoading(false);
      });
  }, [orderNumber, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">Commande introuvable</p>
          <Link href="/boutique">
            <Button>Retour à la boutique</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-12 max-w-2xl">
        
        {/* Success animation */}
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 15 }}
          className="flex justify-center mb-6"
        >
          <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center">
            <CheckCircle className="w-12 h-12 text-white" />
          </div>
        </motion.div>

        {/* Main message */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-center mb-8"
        >
          <h1 className="font-serif text-3xl font-semibold mb-3">
            Commande confirmée !
          </h1>
          <p className="text-muted-foreground text-lg">
            Merci pour votre commande, {order.customer_name}
          </p>
        </motion.div>

        {/* Order details card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-muted/30 rounded-2xl p-6 mb-6"
        >
          <div className="flex items-center gap-3 mb-4 pb-4 border-b border-border">
            <Package className="w-5 h-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Numéro de commande</p>
              <p className="font-mono font-semibold text-lg">#{order.order_number}</p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Téléphone</span>
              <span className="font-medium">{order.customer_phone}</span>
            </div>

            <div className="flex justify-between gap-4">
              <span className="text-muted-foreground shrink-0">Adresse de livraison</span>
              <span className="font-medium text-right">
                {order.shipping_quartier && `${order.shipping_quartier}, `}
                {order.shipping_address}, {order.shipping_city}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-muted-foreground">Mode de paiement</span>
              <span className="font-medium">
                {order.payment_method === 'CASH' && 'Paiement à la livraison'}
                {order.payment_method === 'ORANGE_MONEY' && 'Orange Money'}
                {order.payment_method === 'WAVE' && 'Wave'}
              </span>
            </div>

            <div className="flex justify-between pt-3 border-t border-border">
              <span className="font-semibold">Total</span>
              <span className="font-bold text-xl text-primary">
                {parseFloat(order.total.toString()).toLocaleString('fr-FR')} FCFA
              </span>
            </div>
          </div>
        </motion.div>

        {/* Next steps */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-blue-50 dark:bg-blue-950/30 rounded-xl p-5 mb-8"
        >
          <h3 className="font-semibold mb-2 text-blue-900 dark:text-blue-100">
            Prochaines étapes
          </h3>
          <ul className="space-y-2 text-sm text-blue-800 dark:text-blue-200">
            <li className="flex items-start gap-2">
              <span className="text-blue-500 mt-0.5">•</span>
              <span>Vous recevrez un appel de confirmation sous 24h</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-blue-500 mt-0.5">•</span>
              <span>Livraison estimée : 2-5 jours ouvrables</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-blue-500 mt-0.5">•</span>
              <span>Conservez votre numéro de commande pour le suivi</span>
            </li>
          </ul>
        </motion.div>

        {/* Action buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <Link href="/boutique" className="flex-1">
            <Button variant="outline" className="w-full h-12 gap-2">
              <Home className="w-4 h-4" />
              Retour à la boutique
            </Button>
          </Link>
          
          <Link href={`/commande/${order.order_number}`} className="flex-1">
            <Button className="w-full h-12 gap-2">
              Voir ma commande
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </motion.div>

        {/* Support info */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="text-center mt-8 text-sm text-muted-foreground"
        >
          <p>Une question ? Contactez-nous sur WhatsApp</p>
          <a 
            href="https://wa.me/221771234567" 
            className="text-primary hover:underline font-medium"
            target="_blank"
            rel="noopener noreferrer"
          >
            +221 77 123 45 67
          </a>
        </motion.div>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    }>
      <SuccessContent />
    </Suspense>
  );
}