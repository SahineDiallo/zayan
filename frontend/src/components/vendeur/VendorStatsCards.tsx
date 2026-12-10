import { CircleDollarSign, Package, ShoppingBag, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { Skeleton } from '@/src/components/ui/skeleton';
import type { VendorStats } from '@/src/lib/api';

interface VendorStatsCardsProps {
  stats: VendorStats | null;
  isLoading: boolean;
}

const fmt = (n: number) => Math.round(n).toLocaleString('fr-FR');
const fmtFCFA = (n: number) => `${fmt(n)} FCFA`;

interface TrendIndicatorProps {
  changePct: number | null | undefined;
  // true: up is good (green)/down is bad (red). false: up is bad (red)/down
  // is good (green) — e.g. Returns. null: no judgment either way (Discounts/
  // Tax/Shipping scale with volume, not a signal of good or bad) — always gray.
  goodWhenUp?: boolean | null;
}

// Renders nothing when there's no previous-period baseline to compare
// against (all-time range, or a previous period with zero activity) —
// never fakes a 0%/100% change.
const TrendIndicator = ({ changePct, goodWhenUp = true }: TrendIndicatorProps) => {
  if (changePct === null || changePct === undefined) return null;
  const isUp = changePct > 0;
  const isDown = changePct < 0;
  const Icon = isUp ? TrendingUp : TrendingDown;
  const colorClass =
    goodWhenUp === null || changePct === 0
      ? 'text-cockpit-on-surface-variant'
      : isUp === goodWhenUp
        ? 'text-[#2a7a25]'
        : 'text-cockpit-error';
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${colorClass}`}>
      {(isUp || isDown) && <Icon className="w-3.5 h-3.5" strokeWidth={2} />}
      {Math.abs(changePct)}%
    </span>
  );
};

interface StatCardProps {
  icon: React.ElementType;
  label: string;
  value: string;
  changePct?: number | null;
  goodWhenUp?: boolean | null;
  isLoading: boolean;
  compact?: boolean;
}

// Un montant ne se coupe jamais au milieu (« 20 / 0 / FC / FA ») : le
// nombre reste d'un bloc et l'unité passe en plus petit, sur la même ligne.
const ValueText = ({ value }: { value: string }) => {
  if (!value.endsWith(' FCFA')) return <>{value}</>;
  return (
    <>
      {value.slice(0, -5)}
      <span className="ml-1 text-[0.7em] font-semibold text-cockpit-on-surface-variant">FCFA</span>
    </>
  );
};

const StatCard = ({ icon: Icon, label, value, changePct, goodWhenUp, isLoading, compact }: StatCardProps) => (
  <div className={`border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest rounded-xl flex items-center gap-3 ${compact ? 'p-4' : 'p-5'}`}>
    <Icon className={`${compact ? 'w-6 h-6' : 'w-7 h-7'} text-cockpit-primary-container shrink-0`} strokeWidth={1.5} />
    <div className="min-w-0 w-full">
      {isLoading ? (
        <Skeleton className={compact ? 'h-4 w-16 mb-1.5' : 'h-5 w-20 mb-1.5'} />
      ) : (
        <p className={`${compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'} font-cockpit-display font-bold text-cockpit-on-surface leading-tight whitespace-nowrap`}>
          <ValueText value={value} />
        </p>
      )}
      <div className="flex items-center gap-1.5 flex-wrap">
        <p className="font-cockpit-body text-xs text-cockpit-on-surface-variant">{label}</p>
        {!isLoading && changePct !== undefined && <TrendIndicator changePct={changePct} goodWhenUp={goodWhenUp} />}
      </div>
    </div>
  </div>
);

const VendorStatsCards = ({ stats, isLoading }: VendorStatsCardsProps) => {
  const trends = stats?.trends;

  const primaryTiles = [
    {
      icon: CircleDollarSign,
      label: "Chiffre d'affaires (produits seulement)",
      value: stats ? fmtFCFA(stats.total_revenue) : '—',
      changePct: trends?.total_revenue.change_pct,
    },
    {
      icon: ShoppingBag,
      label: 'Commandes',
      value: stats ? fmt(stats.total_orders) : '—',
      changePct: trends?.total_orders.change_pct,
    },
    {
      icon: Package,
      label: 'Panier moyen',
      value: stats ? fmtFCFA(stats.average_order_value) : '—',
      changePct: trends?.average_order_value.change_pct,
    },
    {
      icon: Users,
      label: 'Clients',
      value: stats ? fmt(stats.total_customers) : '—',
      changePct: trends?.total_customers.change_pct,
    },
  ];

  return (
    <div className="@container">
      <div className="grid grid-cols-2 @3xl:grid-cols-4 gap-4">
        {primaryTiles.map((tile) => (
          <StatCard key={tile.label} {...tile} isLoading={isLoading} />
        ))}
      </div>
    </div>
  );
};

// Secondary financial KPI row — Discounts/Tax/Returns/Shipping. Kept as a
// separate export (same file, same card treatment) so vendeur/page.tsx can
// place it directly below the primary row without a second data fetch.
export const VendorSecondaryStatsCards = ({ stats, isLoading }: VendorStatsCardsProps) => {
  const trends = stats?.trends;

  const secondaryTiles = [
    {
      icon: CircleDollarSign,
      label: 'Remises',
      value: stats ? fmtFCFA(stats.total_discounts) : '—',
      changePct: trends?.total_discounts.change_pct,
      goodWhenUp: null,
    },
    {
      icon: CircleDollarSign,
      label: 'Taxes totales',
      value: stats ? fmtFCFA(stats.total_tax) : '—',
      changePct: trends?.total_tax.change_pct,
      goodWhenUp: null,
    },
    {
      icon: CircleDollarSign,
      label: 'Retours',
      value: stats ? fmtFCFA(stats.total_returns) : '—',
      changePct: trends?.total_returns.change_pct,
      goodWhenUp: false,
    },
    {
      icon: CircleDollarSign,
      label: 'Frais de livraison',
      value: stats ? fmtFCFA(stats.total_shipping) : '—',
      changePct: trends?.total_shipping.change_pct,
      goodWhenUp: null,
    },
  ];

  return (
    <div className="@container">
      <div className="grid grid-cols-2 @3xl:grid-cols-4 gap-3">
        {secondaryTiles.map((tile) => (
          <StatCard key={tile.label} {...tile} isLoading={isLoading} compact />
        ))}
      </div>
    </div>
  );
};

export default VendorStatsCards;
