'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Clock, Sparkles, XCircle } from 'lucide-react';
import { useVendor, type VendorStatus } from '@/src/hooks/useVendor';
import { useVendorStats } from '@/src/hooks/useVendorStats';
import VendorStatsCards, { VendorSecondaryStatsCards } from '@/src/components/vendeur/VendorStatsCards';
import VendorStatsCharts from '@/src/components/vendeur/VendorStatsCharts';
import type { VendorStatsRange } from '@/src/lib/api';

const statusConfig: Record<VendorStatus, { label: string; color: string; bg: string; icon: typeof Clock; description: string }> = {
  PENDING: {
    label: 'En attente de validation',
    color: 'text-[#f39c12]',
    bg: 'bg-[#f39c12]/10',
    icon: Clock,
    description: 'Votre boutique est en cours d’examen par notre équipe. Vous serez notifié dès qu’elle sera approuvée.',
  },
  APPROVED: {
    label: 'Approuvée',
    color: 'text-[#27ae60]',
    bg: 'bg-[#27ae60]/10',
    icon: CheckCircle2,
    description: 'Votre boutique est visible par les acheteurs sur Zayan.',
  },
  REJECTED: {
    label: 'Rejetée',
    color: 'text-discount',
    bg: 'bg-discount/10',
    icon: XCircle,
    description: 'Votre demande a été rejetée. Consultez le motif ci-dessous et contactez-nous si besoin.',
  },
  SUSPENDED: {
    label: 'Suspendue',
    color: 'text-body',
    bg: 'bg-[#f0f0f0]',
    icon: AlertTriangle,
    description: 'Votre boutique est actuellement suspendue et n’est plus visible par les acheteurs.',
  },
};

const VendeurOverviewPage = () => {
  const { vendor } = useVendor();
  const [range, setRange] = useState<VendorStatsRange>('30');
  const { stats, isLoading: statsLoading } = useVendorStats(range);

  if (!vendor) return null;

  // Shops go live automatically now — only surface the banner when something
  // needs the vendor's attention (rejected / suspended / the rare pending).
  const status = statusConfig[vendor.status];
  const StatusIcon = status.icon;
  const showStatusBanner = vendor.status !== 'APPROVED';

  const isDiankh = vendor.plan === 'DIANKH_BI';
  const trialing = vendor.subscription_status === 'TRIALING';
  const pastDue = vendor.subscription_status === 'PAST_DUE' && !isDiankh;
  const inscriptionDue = isDiankh && !vendor.inscription_paid_at;
  const commissionOwed = isDiankh ? vendor.commission_owed || 0 : 0;

  return (
    <div className="space-y-6">
      {(trialing || pastDue) && (
        <div
          className={`flex flex-wrap items-center gap-3 rounded-[5px] p-4 ${
            pastDue ? 'bg-discount/10' : 'bg-rose-brand/10'
          }`}
        >
          <Sparkles className={`h-5 w-5 shrink-0 ${pastDue ? 'text-discount' : 'text-rose-brand'}`} />
          <p className="text-sm text-foreground">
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
            className="ml-auto rounded-full bg-rose-brand px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-brand-dark"
          >
            Activer mon abonnement
          </Link>
        </div>
      )}

      {inscriptionDue && (
        <div className="flex flex-wrap items-center gap-3 rounded-[5px] bg-discount/10 p-4">
          <Sparkles className="h-5 w-5 shrink-0 text-discount" />
          <p className="text-sm text-foreground">
            Réglez l’inscription unique <span className="font-semibold">Diankh Bi</span> pour rendre votre boutique visible.
          </p>
          <Link
            href="/vendeur/abonnement"
            className="ml-auto rounded-full bg-rose-brand px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-brand-dark"
          >
            Payer l’inscription
          </Link>
        </div>
      )}

      {!inscriptionDue && commissionOwed > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-[5px] bg-rose-brand/10 p-4">
          <Sparkles className="h-5 w-5 shrink-0 text-rose-brand" />
          <p className="text-sm text-foreground">
            Commission Zayan à régler :{' '}
            <span className="font-semibold">{commissionOwed.toLocaleString('fr-FR')} FCFA</span> sur vos ventes en caisse.
          </p>
          <Link
            href="/vendeur/abonnement"
            className="ml-auto rounded-full bg-rose-brand px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-brand-dark"
          >
            Régler la commission
          </Link>
        </div>
      )}

      {showStatusBanner && (
        <div className={`flex items-start gap-3 rounded-[5px] p-4 ${status.bg}`}>
          <StatusIcon className={`w-5 h-5 shrink-0 mt-0.5 ${status.color}`} />
          <div>
            <p className={`text-sm font-semibold ${status.color}`}>{status.label}</p>
            <p className="text-sm text-body mt-0.5">{status.description}</p>
            {vendor.status === 'REJECTED' && vendor.rejection_reason && (
              <p className="text-sm text-foreground mt-2 italic">&laquo; {vendor.rejection_reason} &raquo;</p>
            )}
          </div>
        </div>
      )}

      <VendorStatsCards stats={stats} isLoading={statsLoading} />

      <VendorSecondaryStatsCards stats={stats} isLoading={statsLoading} />

      <VendorStatsCharts stats={stats} range={range} onRangeChange={setRange} isLoading={statsLoading} />
    </div>
  );
};

export default VendeurOverviewPage;
