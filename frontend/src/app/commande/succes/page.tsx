// app/commande/succes/page.tsx
'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle, Package, ArrowRight, Home, Clock, XCircle, Loader2 } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Skeleton } from '@/src/components/ui/skeleton';
import { apiClient } from '@/src/lib/apiClient';
import { useShopSite, useSiteHref } from '@/src/components/boutique/ShopSiteContext';
import Link from 'next/link';

const OrderSuccessSkeleton = () => (
  <div className="min-h-screen bg-background flex items-center justify-center p-4">
    <div className="max-w-lg w-full">
      <div className="text-center mb-8">
        <Skeleton className="w-14 h-14 rounded-full mx-auto mb-4" />
        <Skeleton className="h-7 w-64 mx-auto mb-3" />
        <Skeleton className="h-5 w-48 mx-auto" />
      </div>
      <div className="bg-[var(--surface-alt,#f8f8f8)] rounded-2xl p-6 mb-6">
        <div className="flex items-center gap-3 mb-4 pb-4 border-b border-[var(--line,#e0e0e0)]">
          <Skeleton className="w-5 h-5 rounded-full shrink-0" />
          <div className="space-y-1.5">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

interface OrderDetails {
  order_number: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_quartier: string;
  subtotal: number;
  /** Montant demandé par Wave (produits + frais), calculé par le serveur. */
  wave_fee?: number;
  wave_total?: number;
  shipping_cost: number;
  total: number;
  status: string;
  payment_method: string;
  payment_status: string;
  created_at: string;
}

function SuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  // Dans le site d'une boutique, les liens et le nouveau paiement Wave y restent.
  const shopSite = useShopSite();
  const siteHref = useSiteHref();
  const catalogHref = siteHref('/boutique');
  const orderNumber = searchParams.get('order_number');
  const waveParam = searchParams.get('wave'); // 'ok' | 'err' | null

  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!orderNumber) {
      router.push(catalogHref);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const detail = await apiClient.get<OrderDetails>(`/orders/${orderNumber}/`);
        // Wave order not yet marked paid → reconcile against Wave directly
        // (covers a webhook that hasn't landed yet).
        if (detail.payment_method === 'WAVE' && detail.payment_status !== 'PAID') {
          try {
            const reco = await apiClient.get<{ payment_status: string; status: string }>(
              `/checkout/wave/${orderNumber}/`,
            );
            detail.payment_status = reco.payment_status;
            detail.status = reco.status;
          } catch {
            /* keep detail as-is */
          }
        }
        if (!cancelled) {
          setOrder(detail);
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to load order:', err);
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [orderNumber, router, catalogHref]);

  const retryWavePayment = async () => {
    if (!orderNumber) return;
    setRetrying(true);
    try {
      const { wave_launch_url } = await apiClient.post<{ wave_launch_url: string }>(
        '/checkout/wave/',
        { order_number: orderNumber, boutique: shopSite?.slug },
      );
      window.location.href = wave_launch_url;
    } catch (err) {
      console.error('Retry failed:', err);
      setRetrying(false);
    }
  };

  if (loading) {
    return <OrderSuccessSkeleton />;
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">Commande introuvable</p>
          <Link href={catalogHref}>
            <Button>Retour à la boutique</Button>
          </Link>
        </div>
      </div>
    );
  }

  const wavePending = order.payment_method === 'WAVE' && order.payment_status !== 'PAID';

  if (wavePending) {
    const failed = waveParam === 'err' || order.payment_status === 'FAILED';
    return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-12 max-w-lg text-center">
          <div className="flex justify-center mb-6">
            <div className={`w-20 h-20 rounded-full flex items-center justify-center ${failed ? 'bg-discount/10' : 'bg-amber-100'}`}>
              {failed
                ? <XCircle className="w-11 h-11 text-discount" />
                : <Clock className="w-11 h-11 text-amber-500" />}
            </div>
          </div>
          <h1 className="font-serif text-2xl font-semibold mb-2">
            {failed ? 'Paiement non finalisé' : 'En attente de votre paiement'}
          </h1>
          <p className="text-muted-foreground mb-1">
            Commande <span className="font-mono font-semibold">#{order.order_number}</span> ·{' '}
            {parseFloat(String(order.wave_total ?? order.subtotal ?? order.total)).toLocaleString('fr-FR')} FCFA à payer sur Wave
          </p>
          <p className="text-sm text-muted-foreground mb-8">
            {failed
              ? 'Votre paiement Wave n\'a pas abouti. Vous pouvez réessayer — votre commande est conservée.'
              : 'Si vous venez de payer, la confirmation peut prendre quelques instants. Sinon, relancez le paiement.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button onClick={retryWavePayment} disabled={retrying} className="h-12 gap-2">
              {retrying ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              Payer avec Wave
            </Button>
            <Button variant="outline" onClick={() => window.location.reload()} className="h-12 gap-2">
              J&apos;ai déjà payé — actualiser
            </Button>
          </div>
          <div className="mt-8">
            <Link href={catalogHref} className="text-sm text-primary hover:underline">Retour à la boutique</Link>
          </div>
        </div>
      </div>
    );
  }

  const paidWithWave = order.payment_method === 'WAVE' && order.payment_status === 'PAID';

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
            {paidWithWave ? 'Commande confirmée & payée !' : 'Commande confirmée !'}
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
                {order.payment_method === 'WAVE' && 'Wave (produits)'}
              </span>
            </div>

            <div className="flex justify-between pt-3 border-t border-border">
              <span className="text-muted-foreground">
                Produits {paidWithWave ? '' : '(à payer à la livraison)'}
              </span>
              <span className="font-medium">
                {parseFloat(String(order.subtotal ?? order.total)).toLocaleString('fr-FR')} FCFA
              </span>
            </div>
            {paidWithWave && Number(order.wave_fee) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Frais de paiement Wave</span>
                <span className="font-medium">
                  {parseFloat(String(order.wave_fee)).toLocaleString('fr-FR')} FCFA
                </span>
              </div>
            )}
            {paidWithWave && (
              <div className="flex justify-between font-semibold">
                <span>Payé sur Wave</span>
                <span>
                  {parseFloat(String(order.wave_total ?? order.subtotal)).toLocaleString('fr-FR')} FCFA
                </span>
              </div>
            )}
            {Number(order.shipping_cost) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Livraison (à régler au livreur)</span>
                <span className="font-medium">
                  {parseFloat(String(order.shipping_cost)).toLocaleString('fr-FR')} FCFA
                </span>
              </div>
            )}
          </div>
        </motion.div>

        {/* Next steps */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="border border-border rounded-xl p-5 mb-8"
        >
          <h3 className="font-semibold mb-2 text-foreground">
            Prochaines étapes
          </h3>
          <ul className="space-y-2 text-sm text-foreground">
            <li className="flex items-start gap-2">
              <span className="text-primary mt-0.5">•</span>
              <span>La boutique prépare votre commande.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary mt-0.5">•</span>
              <span>Vous recevez un message WhatsApp quand elle part en livraison, avec le contact du livreur.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary mt-0.5">•</span>
              <span>Conservez votre numéro de commande pour la suivre.</span>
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
          <Link href={catalogHref} className="flex-1">
            <Button variant="outline" className="w-full h-12 gap-2">
              <Home className="w-4 h-4" />
              Retour à la boutique
            </Button>
          </Link>
          
          <Link href={siteHref(`/commande/${order.order_number}`)} className="flex-1">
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
          {shopSite?.whatsappHref ? (
            <>
              <p>Une question sur votre commande ?</p>
              <a
                href={shopSite.whatsappHref}
                className="text-primary hover:underline font-medium"
                target="_blank"
                rel="noopener noreferrer"
              >
                Écrire à la boutique sur WhatsApp
              </a>
            </>
          ) : (
            <>
              <p>Une question ? Contactez-nous sur WhatsApp</p>
              <a
                href="https://wa.me/221781695704"
                className="text-primary hover:underline font-medium"
                target="_blank"
                rel="noopener noreferrer"
              >
                +221 78 169 57 04
              </a>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <Suspense fallback={<OrderSuccessSkeleton />}>
      <SuccessContent />
    </Suspense>
  );
}