'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Select from '@/src/components/ui/select';
import { STATUS_COLORS } from './OrderStatusBadge';
import type { VendorStats, VendorStatsRange } from '@/src/lib/api';

interface VendorStatsChartsProps {
  stats: VendorStats | null;
  range: VendorStatsRange;
  onRangeChange: (range: VendorStatsRange) => void;
  isLoading: boolean;
}

const formatDayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

const VendorStatsCharts = ({ stats, range, onRangeChange, isLoading }: VendorStatsChartsProps) => {
  const daily = (stats?.daily ?? []).map((d) => ({ ...d, label: formatDayLabel(d.date) }));
  const statusBreakdown = stats?.status_breakdown ?? [];
  const maxStatusCount = Math.max(1, ...statusBreakdown.map((e) => e.count));

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-4">
        <h3 className="text-sm font-bold text-foreground">Ventes</h3>
        <Select
          value={range}
          onChange={(e) => onRangeChange(e.target.value as VendorStatsRange)}
          wrapperClassName="w-44"
        >
          <option value="7">7 derniers jours</option>
          <option value="30">30 derniers jours</option>
          <option value="90">90 derniers jours</option>
          <option value="all">Tout</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 border border-[#e0e0e0] rounded-[5px] p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-body mb-4">Chiffre d&apos;affaires par jour</p>
          <div className={`h-64 transition-opacity ${isLoading ? 'opacity-50' : ''}`}>
            {daily.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-body">Aucune donnée</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={daily} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#666666', fontSize: 11 }}
                    axisLine={{ stroke: '#e0e0e0' }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis tick={{ fill: '#666666', fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                  <Tooltip
                    contentStyle={{ border: '1px solid #e0e0e0', borderRadius: 5, fontSize: 13 }}
                    cursor={{ fill: '#f8f8f8' }}
                    formatter={(value) => [`${Math.round(Number(value)).toLocaleString('fr-FR')} FCFA`, 'Ventes']}
                  />
                  <Bar dataKey="revenue" fill="#000000" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="border border-[#e0e0e0] rounded-[5px] p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-body mb-4">Statut des commandes</p>
          {statusBreakdown.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-body">Aucune donnée</div>
          ) : (
            <div className="space-y-3">
              {statusBreakdown.map((entry) => (
                <div key={entry.status}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-body">{entry.status_display}</span>
                    <span className="font-semibold text-foreground">{entry.count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#f0f0f0] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${(entry.count / maxStatusCount) * 100}%`, backgroundColor: STATUS_COLORS[entry.status] }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VendorStatsCharts;
