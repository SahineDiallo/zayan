import { CircleDollarSign, Clock, Package, ShoppingBag } from 'lucide-react';
import type { VendorStats } from '@/src/lib/api';

interface VendorStatsCardsProps {
  stats: VendorStats | null;
  isLoading: boolean;
}

const fmt = (n: number) => Math.round(n).toLocaleString('fr-FR');

const VendorStatsCards = ({ stats, isLoading }: VendorStatsCardsProps) => {
  const tiles = [
    { icon: ShoppingBag, label: 'Commandes', value: stats ? fmt(stats.total_orders) : '—' },
    { icon: CircleDollarSign, label: "Chiffre d'affaires", value: stats ? `${fmt(stats.total_revenue)} FCFA` : '—' },
    { icon: Clock, label: 'En attente', value: stats ? fmt(stats.pending_orders) : '—' },
    { icon: Package, label: 'Panier moyen', value: stats ? `${fmt(stats.average_order_value)} FCFA` : '—' },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      {tiles.map(({ icon: Icon, label, value }) => (
        <div
          key={label}
          className={`border border-[#e0e0e0] rounded-[5px] p-5 flex items-center gap-3 transition-opacity ${isLoading ? 'opacity-60' : ''}`}
        >
          <Icon className="w-7 h-7 text-primary shrink-0" strokeWidth={1.5} />
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-bold text-foreground leading-tight break-words">{value}</p>
            <p className="text-xs text-body">{label}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

export default VendorStatsCards;
