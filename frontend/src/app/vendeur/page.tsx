'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  AlertTriangle, CheckCircle2, Check, ChevronRight, Clock, CreditCard, Link as LinkIcon,
  PackagePlus, QrCode, Share2, Sparkles, Store, Truck, Wallet, XCircle,
} from 'lucide-react';
import { useVendor, type VendorStatus } from '@/src/hooks/useVendor';
import { useVendorStats } from '@/src/hooks/useVendorStats';
import { useVendorOrders } from '@/src/hooks/useVendorOrders';
import { useVendorInventory } from '@/src/hooks/useVendorInventory';
import VendorStatsCards, { VendorSecondaryStatsCards } from '@/src/components/vendeur/VendorStatsCards';
import VendorStatsCharts from '@/src/components/vendeur/VendorStatsCharts';
import OrderStatusBadge from '@/src/components/vendeur/OrderStatusBadge';
import { Skeleton } from '@/src/components/ui/skeleton';
import { apiClient } from '@/src/lib/apiClient';
import type { VendorStatsRange, PosPaymentMethod } from '@/src/lib/api';

const statusConfig: Record<VendorStatus, { label: string; color: string; bg: string; icon: typeof Clock; description: string }> = {
  PENDING: {
    label: 'En attente de validation',
    color: 'text-[#f39c12]',
    bg: 'bg-cockpit-warning-container',
    icon: Clock,
    description: 'Votre boutique est en cours d’examen par notre équipe. Vous serez notifié dès qu’elle sera approuvée.',
  },
  APPROVED: {
    label: 'Approuvée',
    color: 'text-[#27ae60]',
    bg: 'bg-cockpit-success-container',
    icon: CheckCircle2,
    description: 'Votre boutique est visible par les acheteurs sur Zayan.',
  },
  REJECTED: {
    label: 'Rejetée',
    color: 'text-cockpit-error',
    bg: 'bg-cockpit-error-container',
    icon: XCircle,
    description: 'Votre demande a été rejetée. Consultez le motif ci-dessous et contactez-nous si besoin.',
  },
  SUSPENDED: {
    label: 'Suspendue',
    color: 'text-cockpit-on-surface-variant',
    bg: 'bg-[#f0f0f0]',
    icon: AlertTriangle,
    description: 'Votre boutique est actuellement suspendue et n’est plus visible par les acheteurs.',
  },
};

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: 'Espèces',
  WAVE: 'Wave Pay',
  ORANGE_MONEY: 'Orange Money',
};

const fmtFCFA = (n: number | string) => `${Math.round(Number(n)).toLocaleString('fr-FR')} F`;

const QUICK_ACTIONS = [
  { href: '/vendeur/caisse', label: 'Vente Caisse', icon: Wallet, primary: true, permission: 'pos' as const },
  { href: '/vendeur/produits/nouveau', label: 'Nouveau Produit', icon: PackagePlus, permission: 'products' as const },
  { href: '/vendeur/parametres', label: 'Lien Wave/OM', icon: LinkIcon, permission: 'settings' as const },
  { href: '/vendeur/boutique', label: 'QR / Partage', icon: QrCode, permission: 'storefront' as const },
];

const VendeurOverviewPage = () => {
  const { vendor, refresh: refreshVendor } = useVendor();
  const [range, setRange] = useState<VendorStatsRange>('30');
  const { stats, isLoading: statsLoading } = useVendorStats(range);
  const { orders: recentOrders, isLoading: ordersLoading } = useVendorOrders({ ordering: '-created_at' });
  // Deliberately separate from stats.pending_orders (which is scoped to the
  // period toggle above) — "needs action now" must never hide an old
  // unconfirmed order just because the vendor is looking at a narrower
  // reporting window.
  const { count: pendingOrdersCount } = useVendorOrders({ status: 'PENDING' });
  const { rows: lowStockRows, summary: inventorySummary } = useVendorInventory({ stockStatus: 'low', ordering: 'stock' });
  const [togglingShop, setTogglingShop] = useState(false);

  if (!vendor) return null;

  const status = statusConfig[vendor.status];
  const StatusIcon = status.icon;
  const showStatusBanner = vendor.status !== 'APPROVED';

  const isDiankh = vendor.plan === 'DIANKH_BI';
  const trialing = vendor.subscription_status === 'TRIALING';
  const pastDue = vendor.subscription_status === 'PAST_DUE' && !isDiankh;
  const inscriptionDue = isDiankh && !vendor.inscription_paid_at;
  const commissionOwed = isDiankh ? vendor.commission_owed || 0 : 0;

  const pendingCount = pendingOrdersCount;
  const worstStockRow = lowStockRows[0] ?? null;
  const lowStockCount = inventorySummary?.low_stock_count ?? 0;

  const visibleActions = QUICK_ACTIONS.filter((a) => {
    if (a.permission === 'pos') return vendor.plan_features.pos;
    return vendor.my_permissions?.[a.permission] ?? false;
  });

  const toggleShopOpen = async () => {
    setTogglingShop(true);
    try {
      await apiClient.patch(`/vendors/${vendor.slug}/`, { is_active: !vendor.is_active });
      await refreshVendor();
    } finally {
      setTogglingShop(false);
    }
  };

  const shareShop = async () => {
    const url = `${window.location.origin}/boutiques/${vendor.slug}`;
    if (navigator.share) {
      try { await navigator.share({ title: vendor.name, url }); return; } catch { /* user cancelled */ }
    }
    navigator.clipboard?.writeText(url);
  };

  return (
    <div className="space-y-4 font-cockpit-body">
      {/* Subscription / commission / status banners — unchanged logic */}
      {(trialing || pastDue) && (
        <div
          className={`flex flex-wrap items-center gap-3 rounded-xl p-4 ${
            pastDue ? 'bg-cockpit-error-container' : 'bg-cockpit-primary-fixed/40'
          }`}
        >
          <Sparkles className={`h-5 w-5 shrink-0 ${pastDue ? 'text-cockpit-error' : 'text-cockpit-primary-container'}`} />
          <p className="text-sm text-cockpit-on-surface">
            {pastDue ? (
              <>Votre essai <span className="font-semibold">{vendor.plan_info.name}</span> est terminé. Activez votre abonnement pour continuer à vendre.</>
            ) : (
              <>
                Essai <span className="font-semibold">{vendor.plan_info.name}</span> —{' '}
                {vendor.trial_days_left > 0
                  ? `il vous reste ${vendor.trial_days_left} jour${vendor.trial_days_left > 1 ? 's' : ''}.`
                  : 'dernier jour.'}
              </>
            )}
          </p>
          <Link
            href="/vendeur/abonnement"
            className="ml-auto rounded-full bg-cockpit-primary-container px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cockpit-primary"
          >
            Activer mon abonnement
          </Link>
        </div>
      )}

      {inscriptionDue && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-cockpit-error-container p-4">
          <Sparkles className="h-5 w-5 shrink-0 text-cockpit-error" />
          <p className="text-sm text-cockpit-on-surface">
            Réglez l’inscription unique <span className="font-semibold">Jànq-bi</span> pour rendre votre boutique visible.
          </p>
          <Link
            href="/vendeur/abonnement"
            className="ml-auto rounded-full bg-cockpit-primary-container px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cockpit-primary"
          >
            Payer l’inscription
          </Link>
        </div>
      )}

      {!inscriptionDue && commissionOwed > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-cockpit-primary-fixed/40 p-4">
          <Sparkles className="h-5 w-5 shrink-0 text-cockpit-primary-container" />
          <p className="text-sm text-cockpit-on-surface">
            Commission Zayan à régler :{' '}
            <span className="font-semibold">{commissionOwed.toLocaleString('fr-FR')} FCFA</span> sur vos ventes en caisse.
          </p>
          <Link
            href="/vendeur/abonnement"
            className="ml-auto rounded-full bg-cockpit-primary-container px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cockpit-primary"
          >
            Régler la commission
          </Link>
        </div>
      )}

      {showStatusBanner && (
        <div className={`flex items-start gap-3 rounded-xl p-4 ${status.bg}`}>
          <StatusIcon className={`w-5 h-5 shrink-0 mt-0.5 ${status.color}`} />
          <div>
            <p className={`text-sm font-semibold ${status.color}`}>{status.label}</p>
            <p className="text-sm text-cockpit-on-surface-variant mt-0.5">{status.description}</p>
            {vendor.status === 'REJECTED' && vendor.rejection_reason && (
              <p className="text-sm text-cockpit-on-surface mt-2 italic">&laquo; {vendor.rejection_reason} &raquo;</p>
            )}
          </div>
        </div>
      )}

      {/* Shop header: identity, open/closed status, period toggle */}
      <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 md:p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-12 h-12 rounded-full overflow-hidden shrink-0 bg-cockpit-primary-fixed/30 flex items-center justify-center">
              {vendor.logo ? (
                <Image src={vendor.logo} alt={vendor.name} fill sizes="48px" className="object-cover" />
              ) : (
                <Store className="w-5 h-5 text-cockpit-primary-container" />
              )}
              <span
                className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-cockpit-surface-lowest ${
                  vendor.is_active ? 'bg-emerald-500' : 'bg-cockpit-outline'
                }`}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="font-cockpit-body text-lg font-bold text-cockpit-on-surface truncate">{vendor.name}</h1>
                <span className="bg-cockpit-primary-fixed text-cockpit-on-primary-fixed font-cockpit-body text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full shrink-0">
                  {vendor.plan_info.name}
                </span>
              </div>
              <button
                type="button"
                onClick={toggleShopOpen}
                disabled={togglingShop}
                className="flex items-center gap-1.5 text-xs text-cockpit-on-surface-variant disabled:opacity-60"
              >
                <span className={`inline-block w-2 h-2 rounded-full ${vendor.is_active ? 'bg-emerald-500 animate-pulse' : 'bg-cockpit-outline'}`} />
                {vendor.is_active ? 'Boutique ouverte aux commandes' : 'Boutique fermée — appuyer pour rouvrir'}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={shareShop}
            aria-label="Partager la boutique"
            className="w-10 h-10 rounded-full bg-cockpit-surface-container flex items-center justify-center text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors shrink-0"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 bg-cockpit-surface-container p-1 rounded-full">
          {(['7', '30', '90'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`flex-1 py-1.5 px-3 rounded-full text-center font-cockpit-body text-xs font-semibold transition-colors ${
                range === r ? 'bg-cockpit-primary-container text-white shadow-sm' : 'text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
              }`}
            >
              {r === '7' ? '7 jours' : r === '30' ? '30 jours' : '90 jours'}
            </button>
          ))}
        </div>
      </div>

      {/* Priority action: orders awaiting confirmation */}
      {pendingCount > 0 && (
        <div className="rounded-2xl bg-cockpit-primary text-white p-4 md:p-5 relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full pointer-events-none blur-lg" />
          <div className="flex items-start gap-3 relative z-10">
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-cockpit-body text-[11px] font-bold uppercase tracking-wider text-cockpit-primary-fixed">
                  Action prioritaire
                </span>
                <span className="font-cockpit-body text-[11px] font-bold bg-white/20 px-2 py-0.5 rounded-full">Urgent</span>
              </div>
              <p className="font-cockpit-body text-lg font-bold mt-0.5">
                {pendingCount} commande{pendingCount > 1 ? 's' : ''} en attente
              </p>
              <p className="text-sm text-cockpit-primary-fixed opacity-95">À confirmer pour lancer la préparation</p>
              <Link
                href="/vendeur/commandes"
                className="mt-3 inline-flex items-center gap-1.5 bg-cockpit-surface-lowest text-cockpit-primary px-4 py-2 rounded-full font-cockpit-body text-sm font-semibold shadow-sm active:scale-95 transition-transform"
              >
                Traiter les commandes
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {worstStockRow && (
            <div className="mt-4 pt-3 -mx-4 md:-mx-5 -mb-4 md:-mb-5 px-4 md:px-5 pb-4 md:pb-5 bg-black/15 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                <p className="text-xs truncate text-white/90">
                  <strong className="font-semibold">{worstStockRow.product_name} :</strong> reste {worstStockRow.stock} unité{worstStockRow.stock > 1 ? 's' : ''}
                </p>
              </div>
              <Link href="/vendeur/inventaire" className="text-[11px] font-bold underline uppercase tracking-wide text-cockpit-primary-fixed shrink-0">
                Réassort
              </Link>
            </div>
          )}
        </div>
      )}

      {!pendingCount && worstStockRow && (
        <div className="rounded-xl bg-cockpit-warning-container p-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-cockpit-warning shrink-0" />
            <p className="text-xs truncate text-cockpit-on-surface">
              <strong className="font-semibold">{worstStockRow.product_name} :</strong> reste {worstStockRow.stock} unité{worstStockRow.stock > 1 ? 's' : ''}
              {lowStockCount > 1 && ` · ${lowStockCount} produits à réassortir`}
            </p>
          </div>
          <Link href="/vendeur/inventaire" className="text-[11px] font-bold underline uppercase tracking-wide text-cockpit-warning shrink-0">
            Réassort
          </Link>
        </div>
      )}

      <VendorStatsCards stats={stats} isLoading={statsLoading} />

      <VendorSecondaryStatsCards stats={stats} isLoading={statsLoading} />

      {/* Quick actions */}
      {visibleActions.length > 0 && (
        <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 md:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-cockpit-body text-base font-bold text-cockpit-on-surface">Actions Rapides</h2>
            <span className="font-cockpit-body text-[11px] font-bold uppercase tracking-wide text-cockpit-primary-container">Marchand express</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {visibleActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="flex flex-col items-center gap-1.5 p-1 active:scale-95 transition-transform text-center group"
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center shadow-sm transition-colors ${
                    action.primary
                      ? 'bg-cockpit-primary-container text-white group-hover:bg-cockpit-primary'
                      : 'bg-cockpit-surface-container text-cockpit-on-surface group-hover:bg-cockpit-surface-high'
                  }`}
                >
                  <action.icon className="w-5 h-5" />
                </div>
                <span className="font-cockpit-body text-[11px] font-bold text-cockpit-on-surface leading-tight">{action.label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <VendorStatsCharts stats={stats} range={range} onRangeChange={setRange} isLoading={statsLoading} />

      {/* Recent orders */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-cockpit-body text-base font-bold text-cockpit-on-surface">Commandes Récentes</h2>
            {pendingCount > 0 && <span className="w-2 h-2 rounded-full bg-cockpit-primary-container" />}
          </div>
          <Link href="/vendeur/commandes" className="font-cockpit-body text-sm font-semibold text-cockpit-primary-container hover:underline flex items-center">
            Voir tout <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        {ordersLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
          </div>
        ) : recentOrders.length === 0 ? (
          <p className="text-sm text-cockpit-on-surface-variant border border-dashed border-cockpit-outline-variant/40 rounded-xl py-10 text-center">
            Vous n&apos;avez pas encore de vente.
          </p>
        ) : (
          <div className="space-y-3">
            {recentOrders.slice(0, 3).map((order) => (
              <div key={order.pkId} className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-cockpit-body text-sm font-bold text-cockpit-on-surface">#{order.order_number}</span>
                      <OrderStatusBadge status={order.status} label={order.status_display} />
                    </div>
                    <p className="text-sm text-cockpit-on-surface mt-0.5 truncate">{order.customer_name}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-cockpit-body text-base font-bold text-cockpit-primary-container">{fmtFCFA(order.vendor_total)}</p>
                    <span className="inline-block font-cockpit-body text-[10px] font-bold bg-cockpit-secondary-container text-cockpit-on-secondary-container px-1.5 py-0.5 rounded">
                      {PAYMENT_METHOD_LABEL[order.payment_method as PosPaymentMethod] ?? order.payment_method}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-cockpit-on-surface-variant pt-2 mt-2 border-t border-cockpit-outline-variant/20">
                  <span className="text-xs truncate">
                    {order.items.length} article{order.items.length > 1 ? 's' : ''} • {order.items.map((i) => i.product_name).join(', ')}
                  </span>
                  {order.status === 'DELIVERED' ? (
                    <span className="text-[11px] text-cockpit-success font-medium shrink-0 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Livré
                    </span>
                  ) : order.channel === 'ONLINE' ? (
                    <span className="text-[11px] shrink-0 flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5" />
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default VendeurOverviewPage;
