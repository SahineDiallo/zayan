'use client';

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Select from '@/src/components/ui/select';
import { cockpitSelectClass } from '@/src/components/cockpit/Input';
import { Skeleton } from '@/src/components/ui/skeleton';
import { STATUS_COLORS } from './OrderStatusBadge';
import type { VendorDimensionSlice, VendorStats, VendorStatsRange } from '@/src/lib/api';

interface VendorStatsChartsProps {
  stats: VendorStats | null;
  range: VendorStatsRange;
  onRangeChange: (range: VendorStatsRange) => void;
  isLoading: boolean;
}

const formatDayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

const fmtFCFA = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

// Fixed CVD-safe 8-hue categorical palette, used in stable index order so a
// slice's color doesn't shift across range changes. "Autres" always renders
// in the neutral gray also used for PENDING in OrderStatusBadge.
const DONUT_COLORS = [
  '#2a78d6', '#eb6834', '#1baf7a', '#eda100',
  '#e87ba4', '#008300', '#4a3aa7', '#e34948',
];
const AUTRES_COLOR = '#999999';

interface ComboChartProps {
  data: Array<Record<string, unknown>>;
  barKey: string;
  barName: string;
  barColor: string;
  lineKey: string;
  lineName: string;
  lineColor: string;
  barFormatter: (v: number) => string;
  lineFormatter: (v: number) => string;
}

// Bar+line combo on two Y-axes, deliberately dual-axis to match the
// Shopify-reference design. Each axis's ticks are colored to match its own
// series so which scale belongs to which series is never ambiguous.
const ComboChart = ({
  data,
  barKey,
  barName,
  barColor,
  lineKey,
  lineName,
  lineColor,
  barFormatter,
  lineFormatter,
}: ComboChartProps) => (
  <ResponsiveContainer width="100%" height="100%">
    <ComposedChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }} barCategoryGap="10%" barGap={0}>
      <CartesianGrid strokeDasharray="3 3" stroke="#eee" vertical={false} />
      <XAxis
        dataKey="label"
        tick={{ fill: '#666666', fontSize: 11 }}
        axisLine={{ stroke: '#e0e0e0' }}
        tickLine={false}
        interval="preserveStartEnd"
      />
      <YAxis yAxisId="left" tick={{ fill: barColor, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
      <YAxis
        yAxisId="right"
        orientation="right"
        tick={{ fill: lineColor, fontSize: 11 }}
        axisLine={false}
        tickLine={false}
        width={52}
      />
      <Tooltip
        contentStyle={{ border: '1px solid #e0e0e0', borderRadius: 5, fontSize: 13 }}
        cursor={{ fill: '#f8f8f8' }}
        formatter={(value, name) => [name === barName ? barFormatter(Number(value)) : lineFormatter(Number(value)), name]}
      />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      <Bar yAxisId="left" dataKey={barKey} name={barName} fill={barColor} radius={[3, 3, 0, 0]} maxBarSize={36} />
      <Line yAxisId="right" dataKey={lineKey} name={lineName} type="monotone" stroke={lineColor} strokeWidth={2} dot={false} />
    </ComposedChart>
  </ResponsiveContainer>
);

interface DonutChartProps {
  slices: VendorDimensionSlice[];
}

const DonutChart = ({ slices }: DonutChartProps) => (
  <ResponsiveContainer width="100%" height="100%">
    <PieChart>
      <Pie data={slices} dataKey="revenue" nameKey="label" innerRadius={55} outerRadius={80} paddingAngle={2} strokeWidth={0}>
        {slices.map((s, i) => (
          <Cell key={s.label} fill={s.label === 'Autres' ? AUTRES_COLOR : DONUT_COLORS[i % DONUT_COLORS.length]} />
        ))}
      </Pie>
      <Tooltip
        contentStyle={{ border: '1px solid #e0e0e0', borderRadius: 5, fontSize: 13 }}
        formatter={(value) => [fmtFCFA(Number(value)), '']}
      />
      <Legend layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 12 }} />
    </PieChart>
  </ResponsiveContainer>
);

const ChartCard = ({ title, isEmpty, isLoading, children }: { title: string; isEmpty: boolean; isLoading: boolean; children: React.ReactNode }) => (
  <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
    <p className="font-cockpit-body text-xs font-bold uppercase tracking-wide text-cockpit-on-surface-variant mb-4">{title}</p>
    <div className="h-64">
      {isLoading ? (
        <Skeleton className="h-full w-full" />
      ) : isEmpty ? (
        <div className="h-full flex items-center justify-center text-sm text-cockpit-on-surface-variant">Aucune donnée</div>
      ) : (
        children
      )}
    </div>
  </div>
);

const VendorStatsCharts = ({ stats, range, onRangeChange, isLoading }: VendorStatsChartsProps) => {
  const daily = (stats?.daily ?? []).map((d) => ({
    ...d,
    label: formatDayLabel(d.date),
    average_order_value: d.order_count ? d.revenue / d.order_count : 0,
  }));
  const statusBreakdown = stats?.status_breakdown ?? [];
  const maxStatusCount = Math.max(1, ...statusBreakdown.map((e) => e.count));
  const byQuartier = stats?.by_quartier ?? [];
  const byCategory = stats?.by_category ?? [];

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Ventes</h2>
        <Select
          value={range}
          onChange={(e) => onRangeChange(e.target.value as VendorStatsRange)}
          wrapperClassName="w-44"
          className={cockpitSelectClass}
        >
          <option value="7">7 derniers jours</option>
          <option value="30">30 derniers jours</option>
          <option value="90">90 derniers jours</option>
          <option value="all">Tout</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <ChartCard title="Ventes & panier moyen" isEmpty={daily.length === 0} isLoading={isLoading}>
          <ComboChart
            data={daily}
            barKey="revenue"
            barName="Ventes"
            barColor="#970046"
            lineKey="average_order_value"
            lineName="Panier moyen"
            lineColor="#e34948"
            barFormatter={fmtFCFA}
            lineFormatter={fmtFCFA}
          />
        </ChartCard>

        <ChartCard title="Clients & commandes" isEmpty={daily.length === 0} isLoading={isLoading}>
          <ComboChart
            data={daily}
            barKey="customer_count"
            barName="Clients"
            barColor="#970046"
            lineKey="order_count"
            lineName="Commandes"
            lineColor="#e34948"
            barFormatter={(v) => Math.round(v).toLocaleString('fr-FR')}
            lineFormatter={(v) => Math.round(v).toLocaleString('fr-FR')}
          />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ChartCard title="Ventes par quartier" isEmpty={byQuartier.length === 0} isLoading={isLoading}>
          <DonutChart slices={byQuartier} />
        </ChartCard>

        <ChartCard title="Ventes par catégorie" isEmpty={byCategory.length === 0} isLoading={isLoading}>
          <DonutChart slices={byCategory} />
        </ChartCard>

        <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
          <p className="font-cockpit-body text-xs font-bold uppercase tracking-wide text-cockpit-on-surface-variant mb-4">Statut des commandes</p>
          {statusBreakdown.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-cockpit-on-surface-variant">Aucune donnée</div>
          ) : (
            <div className="space-y-3">
              {statusBreakdown.map((entry) => (
                <div key={entry.status}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-cockpit-on-surface-variant">{entry.status_display}</span>
                    <span className="font-semibold text-cockpit-on-surface">{entry.count}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-cockpit-surface-container overflow-hidden">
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
