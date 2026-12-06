import type { VendorPlanUsage } from '@/src/hooks/useVendor';

const GAUGES: { key: keyof VendorPlanUsage; label: string; suffix?: string }[] = [
  { key: 'products', label: 'Produits' },
  { key: 'staff_seats', label: 'Employés' },
  { key: 'stock_locations', label: 'Emplacements de stock' },
  { key: 'assistant_messages', label: "Messages de l'assistant", suffix: ' ce mois-ci' },
];

const fmt = (n: number) => n.toLocaleString('fr-FR');

/** Usage de l'offre : ce qui est compté, contre la limite (null = illimité). */
const PlanUsageGauges = ({ usage, planName }: { usage: VendorPlanUsage; planName: string }) => (
  <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
    <p className="text-sm font-semibold text-cockpit-on-surface">Votre usage avec {planName}</p>
    <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
      {GAUGES.map(({ key, label, suffix = '' }) => {
        const entry = usage[key];
        if (!entry) return null;
        const { used, limit } = entry;
        const share = limit ? Math.min(used / limit, 1) : limit === 0 ? 1 : 0;
        const over = limit !== null && used > limit;
        const near = limit !== null && !over && limit > 0 && used >= limit * 0.8;
        const value = limit === null
          ? `${fmt(used)}${suffix}, sans limite`
          : limit === 0 && used === 0
            ? `Non inclus dans ${planName}`
            : `${fmt(used)} sur ${fmt(limit)}${suffix}`;
        return (
          <div key={key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <dt className="text-cockpit-on-surface-variant">{label}</dt>
              <dd className={`font-semibold tabular-nums ${over ? 'text-cockpit-error' : 'text-cockpit-on-surface'}`}>{value}</dd>
            </div>
            {limit !== null && (limit > 0 || used > 0) && (
              <div
                className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cockpit-surface-container"
                role="presentation"
              >
                <div
                  className={`h-full rounded-full ${
                    over || limit === 0 ? 'bg-cockpit-error' : near ? 'bg-cockpit-warning' : 'bg-cockpit-primary-container'
                  }`}
                  style={{ width: `${Math.round(share * 100)}%` }}
                />
              </div>
            )}
          </div>
        );
      })}
    </dl>
  </div>
);

export default PlanUsageGauges;
