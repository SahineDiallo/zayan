'use client';

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useAnalyticsOverview, useAnalyticsTimeseries } from '@/src/hooks/useAdminAnalytics';
import { Skeleton } from '@/src/components/ui/skeleton';

const F = (n: number | null | undefined) =>
  n == null ? '—' : `${Math.round(n).toLocaleString('fr-FR')}`;
const FCFA = (n: number | null | undefined) => `${F(n)} FCFA`;
const PCT = (n: number | null | undefined) => (n == null ? '—' : `${n}%`);
const monthLabel = (m: string) => {
  const [y, mo] = m.split('-');
  return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
};

const ROSE = '#c81cc8';
const DONUT = ['#c81cc8', '#eda100', '#1baf7a'];

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'rose' | 'red' | 'green' }) {
  const toneCls =
    tone === 'rose' ? 'text-rose-brand' : tone === 'red' ? 'text-discount' : tone === 'green' ? 'text-[#1baf7a]' : 'text-foreground';
  return (
    <div className="rounded-xl border border-[#eee] bg-white p-4">
      <p className="text-xs font-medium text-body">{label}</p>
      <p className={`mt-1 text-xl font-bold ${toneCls}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-body">{sub}</p>}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#eee] bg-white p-4">
      <p className="mb-3 text-sm font-semibold text-foreground">{title}</p>
      <div className="h-64">{children}</div>
    </div>
  );
}

const AdminRevenusPage = () => {
  const { data: o, isLoading } = useAnalyticsOverview();
  const { data: ts } = useAnalyticsTimeseries(12);

  if (isLoading || !o) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
        </div>
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const series = (ts ?? []).map((r) => ({
    ...r,
    label: monthLabel(r.month),
    churned_mrr: -Math.abs(r.churned_mrr), // render below the axis
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">Revenus récurrents</h1>
        <p className="mt-1 text-sm text-body">
          Au {new Date(o.as_of).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="MRR" value={FCFA(o.mrr)} tone="rose"
          sub={`${o.net_new_mrr_month >= 0 ? '+' : ''}${F(o.net_new_mrr_month)} ce mois`} />
        <Tile label="ARR" value={FCFA(o.arr)} tone="rose" />
        <Tile label="ARPA" value={FCFA(o.arpa)} />
        <Tile label="Revenu du mois" value={FCFA(o.revenue_month)} sub={`Total encaissé ${F(o.revenue_total)}`} />
        <Tile label="Comptes actifs" value={F(o.counts.active)} tone="green" />
        <Tile label="En essai" value={F(o.counts.trialing)}
          sub={`${o.trials_ending_7d} finit sous 7 j · ${FCFA(o.trial_mrr)} potentiels`} />
        <Tile label="Impayés" value={F(o.counts.past_due)} tone={o.counts.past_due ? 'red' : undefined}
          sub={`${o.counts.canceled} annulés`} />
        <Tile label="Churn (mois)" value={PCT(o.churn_rate_month)}
          sub={o.trial_conversion_rate != null ? `Conversion essai ${o.trial_conversion_rate}%` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="MRR sur 12 mois">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ left: -12, right: 8, top: 6 }}>
              <defs>
                <linearGradient id="mrr" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={ROSE} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={ROSE} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v) => FCFA(Number(v))} />
              <Area type="monotone" dataKey="mrr" stroke={ROSE} strokeWidth={2} fill="url(#mrr)" name="MRR" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Nouveau vs perdu (MRR)">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ left: -12, right: 8, top: 6 }} stackOffset="sign">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v) => FCFA(Math.abs(Number(v)))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="new_mrr" name="Nouveau" fill="#1baf7a" stackId="m" />
              <Bar dataKey="churned_mrr" name="Perdu" fill="#e34948" stackId="m" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Abonnements actifs">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series} margin={{ left: -18, right: 8, top: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={40} allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="active" stroke={ROSE} strokeWidth={2} name="Actifs" dot={false} />
              <Line type="monotone" dataKey="new" stroke="#1baf7a" strokeWidth={1.5} name="Nouveaux" dot={false} />
              <Line type="monotone" dataKey="churned" stroke="#e34948" strokeWidth={1.5} name="Perdus" dot={false} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Revenu encaissé / mois">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ left: -12, right: 8, top: 6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={64} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v) => FCFA(Number(v))} />
              <Bar dataKey="revenue" name="Revenu" fill={ROSE} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard title="Répartition du MRR par offre">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={o.plan_mix} dataKey="mrr" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
              {o.plan_mix.map((_, i) => <Cell key={i} fill={DONUT[i % DONUT.length]} />)}
            </Pie>
            <Tooltip formatter={(v, n) => [FCFA(Number(v)), n]} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
};

export default AdminRevenusPage;
