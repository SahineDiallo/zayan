'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useSiteHref } from '@/src/components/boutique/ShopSiteContext';
import Link from 'next/link';
import { CheckCircle2, Loader2, Package, ShieldAlert, Truck, XCircle } from 'lucide-react';
import { apiClient, ApiError } from '@/src/lib/apiClient';
import { Skeleton } from '@/src/components/ui/skeleton';
import { extractErrorMessage } from '@/src/lib/errors';
import {
  getOrderClaimState, cancelOrder, openClaim,
  CLAIM_REASONS, type OrderClaimState,
} from '@/src/hooks/useClaims';

interface OrderDetails {
  order_number: string;
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
  shipping_city: string;
  shipping_quartier: string;
  subtotal: number;
  shipping_cost: number;
  total: number;
  status: string;
  payment_method: string;
  payment_status: string;
  created_at: string;
}

const STATUS_STEPS = [
  { key: 'CONFIRMED', label: 'Confirmée', icon: CheckCircle2 },
  { key: 'PROCESSING', label: 'En préparation', icon: Package },
  { key: 'SHIPPED', label: 'En livraison', icon: Truck },
  { key: 'DELIVERED', label: 'Livrée', icon: CheckCircle2 },
];
const ORDER_RANK: Record<string, number> = {
  PENDING: 0, CONFIRMED: 1, PROCESSING: 2, SHIPPED: 3, DELIVERED: 4,
};
const F = (n: number | string) => Math.round(Number(n)).toLocaleString('fr-FR');

export default function OrderTrackingPage() {
  const params = useParams<{ order_number: string }>();
  const siteHref = useSiteHref();
  const orderNumber = params.order_number;

  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [claimState, setClaimState] = useState<OrderClaimState | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [cancelling, setCancelling] = useState(false);
  const [showClaim, setShowClaim] = useState(false);
  const [claimReason, setClaimReason] = useState(CLAIM_REASONS[0].value);
  const [claimDetail, setClaimDetail] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const load = async () => {
    try {
      const [detail, cs] = await Promise.all([
        apiClient.get<OrderDetails>(`/orders/${orderNumber}/`),
        getOrderClaimState(orderNumber).catch(() => null),
      ]);
      setOrder(detail);
      setClaimState(cs);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderNumber]);

  const doCancel = async () => {
    if (!confirm('Annuler cette commande ? Cette action est définitive.')) return;
    setCancelling(true);
    setMsg(null);
    try {
      const res = await cancelOrder(orderNumber, 'Annulation par le client');
      setMsg({
        kind: 'ok',
        text: res.refunded
          ? 'Commande annulée. Le remboursement de vos produits a été initié sur Wave.'
          : 'Commande annulée.',
      });
      await load();
    } catch (e) {
      setMsg({ kind: 'err', text: extractErrorMessage(e, "Impossible d'annuler.") });
    } finally {
      setCancelling(false);
    }
  };

  const submitClaim = async () => {
    setClaimBusy(true);
    setMsg(null);
    try {
      await openClaim(orderNumber, { reason: claimReason, detail: claimDetail.trim() });
      setMsg({ kind: 'ok', text: 'Votre signalement a été transmis. Nous revenons vers vous rapidement.' });
      setShowClaim(false);
      setClaimDetail('');
      await load();
    } catch (e) {
      setMsg({ kind: 'err', text: extractErrorMessage(e, "Impossible d'envoyer le signalement.") });
    } finally {
      setClaimBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto max-w-2xl px-4 py-12">
        <Skeleton className="mb-4 h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="container mx-auto max-w-lg px-4 py-16 text-center">
        <p className="mb-4 text-body">Commande introuvable.</p>
        <Link href={siteHref('/boutique')} className="font-semibold text-primary hover:underline">
          Retour à la boutique
        </Link>
      </div>
    );
  }

  const cancelled = order.status === 'CANCELLED' || order.status === 'REFUNDED';
  const rank = ORDER_RANK[order.status] ?? 0;
  const hasOpenClaim = claimState?.claims.some((c) => c.status === 'OPEN');

  return (
    <div className="container mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6">
        <p className="text-xs text-body">Suivi de commande</p>
        <h1 className="font-serif text-2xl font-semibold">#{order.order_number}</h1>
      </div>

      {msg && (
        <p className={`mb-5 rounded-lg border px-3 py-2 text-sm ${
          msg.kind === 'ok'
            ? 'border-[#1baf7a]/30 bg-[#1baf7a]/10 text-[#127a55] in-data-[theme=THIOURAYE]:text-green-300'
            : 'border-discount/30 bg-discount/10 text-discount'
        }`}>
          {msg.text}
        </p>
      )}

      {/* Status */}
      <div className="mb-6 rounded-2xl border border-[var(--line,#eee)] bg-[var(--surface,#fff)] p-5">
        {cancelled ? (
          <div className="flex items-center gap-3 text-discount">
            <XCircle className="h-6 w-6" />
            <p className="font-semibold">
              {order.status === 'REFUNDED' ? 'Commande remboursée' : 'Commande annulée'}
            </p>
          </div>
        ) : (
          <div className="flex justify-between">
            {STATUS_STEPS.map((s, i) => {
              const done = rank >= ORDER_RANK[s.key];
              const Icon = s.icon;
              return (
                <div key={s.key} className="flex flex-1 flex-col items-center gap-1.5 text-center">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    done ? 'bg-action text-on-action' : 'bg-[var(--surface-alt,#f0f0f0)] text-body'
                  }`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className={`text-[11px] ${done ? 'font-semibold text-foreground' : 'text-body'}`}>
                    {s.label}
                  </span>
                  {i < STATUS_STEPS.length - 1 && null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Summary */}
      <div className="mb-6 space-y-2.5 rounded-2xl bg-[var(--surface-alt,#f8f8f8)] p-5 text-sm">
        <Row label="Client" value={order.customer_name} />
        <Row label="Téléphone" value={order.customer_phone} />
        <Row
          label="Livraison"
          value={`${order.shipping_quartier ? `${order.shipping_quartier}, ` : ''}${order.shipping_address}, ${order.shipping_city}`}
        />
        <Row
          label={`Produits${order.payment_status === 'PAID' ? ' (payés)' : ''}`}
          value={`${F(order.subtotal)} FCFA`}
        />
        {Number(order.shipping_cost) > 0 && (
          <Row label="Livraison (à régler au livreur)" value={`${F(order.shipping_cost)} FCFA`} />
        )}
      </div>

      {/* Actions */}
      {!cancelled && (
        <div className="space-y-3">
          {claimState?.can_cancel && (
            <button
              type="button" onClick={doCancel} disabled={cancelling}
              className="inline-flex items-center gap-2 rounded-full border border-discount/40 px-4 py-2.5 text-sm font-semibold text-discount transition-colors hover:bg-discount/5 disabled:opacity-60"
            >
              {cancelling && <Loader2 className="h-4 w-4 animate-spin" />}
              Annuler ma commande
            </button>
          )}
          {claimState && !claimState.can_cancel && claimState.cancel_blocked_reason && (
            <p className="text-xs text-body">{claimState.cancel_blocked_reason}</p>
          )}

          {hasOpenClaim ? (
            <p className="flex items-center gap-2 text-sm text-body">
              <ShieldAlert className="h-4 w-4" /> Un signalement est en cours de traitement.
            </p>
          ) : !showClaim ? (
            <button
              type="button" onClick={() => setShowClaim(true)}
              className="text-sm font-semibold text-primary hover:underline"
            >
              Signaler un problème
            </button>
          ) : (
            <div className="rounded-2xl border border-[var(--line,#eee)] bg-[var(--surface,#fff)] p-4">
              <p className="mb-2 text-sm font-semibold text-foreground">Signaler un problème</p>
              <select
                value={claimReason} onChange={(e) => setClaimReason(e.target.value)}
                className="mb-2 h-9 w-full rounded-md border border-[var(--line,#e0e0e0)] px-2.5 text-sm outline-none focus:border-primary"
              >
                {CLAIM_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
              <textarea
                value={claimDetail} onChange={(e) => setClaimDetail(e.target.value)} rows={3}
                placeholder="Décrivez le problème…"
                className="mb-2 w-full resize-none rounded-md border border-[var(--line,#e0e0e0)] px-3 py-2 text-sm outline-none focus:border-primary"
              />
              <div className="flex gap-2">
                <button
                  type="button" onClick={submitClaim} disabled={claimBusy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-action px-4 py-2 text-sm font-semibold text-on-action hover:bg-action-dark disabled:opacity-60"
                >
                  {claimBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Envoyer
                </button>
                <button
                  type="button" onClick={() => setShowClaim(false)}
                  className="rounded-full px-3 py-2 text-sm text-body hover:text-foreground"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-8">
        <Link href={siteHref('/boutique')} className="text-sm text-primary hover:underline">Retour à la boutique</Link>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0 text-body">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  );
}
