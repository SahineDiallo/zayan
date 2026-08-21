'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Clock, Settings, XCircle } from 'lucide-react';
import { useVendor, type VendorStatus } from '@/src/hooks/useVendor';
import { useVendorStats } from '@/src/hooks/useVendorStats';
import VendorStatsCards from '@/src/components/vendeur/VendorStatsCards';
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

  const status = statusConfig[vendor.status];
  const StatusIcon = status.icon;

  return (
    <div className="space-y-6">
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

      <div className="border border-[#e0e0e0] rounded-[5px] p-5">
        <div className="flex items-center gap-4">
          <div className="relative w-16 h-16 rounded-full overflow-hidden bg-[#f8f8f8] shrink-0">
            {vendor.logo ? (
              <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-body text-lg font-semibold">
                {vendor.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-foreground truncate">{vendor.name}</h2>
            <p className="text-sm text-body line-clamp-2">{vendor.description}</p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 pt-5 border-t border-[#eee] text-sm">
          <div>
            <dt className="text-body">Téléphone</dt>
            <dd className="text-foreground font-medium">{vendor.phone || '—'}</dd>
          </div>
          <div>
            <dt className="text-body">E-mail</dt>
            <dd className="text-foreground font-medium">{vendor.email || '—'}</dd>
          </div>
          <div>
            <dt className="text-body">Numéro Wave</dt>
            <dd className="text-foreground font-medium">{vendor.wave_number || '—'}</dd>
          </div>
          <div>
            <dt className="text-body">Numéro WhatsApp</dt>
            <dd className="text-foreground font-medium">{vendor.whatsapp_number || '—'}</dd>
          </div>
        </dl>

        <Link
          href="/vendeur/parametres"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline mt-5"
        >
          <Settings className="w-4 h-4" />
          Modifier les informations de la boutique
        </Link>
      </div>

      <VendorStatsCards stats={stats} isLoading={statsLoading} />

      <VendorStatsCharts stats={stats} range={range} onRangeChange={setRange} isLoading={statsLoading} />
    </div>
  );
};

export default VendeurOverviewPage;
