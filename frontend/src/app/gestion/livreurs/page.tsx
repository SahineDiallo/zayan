'use client';

import { Fragment, useMemo } from 'react';
import { UserRound } from 'lucide-react';
import { useDrivers, useDriverStats, type Driver, type DriverStat } from '@/src/hooks/useDelivery';
import { VehicleBadge, th, td } from '@/src/components/delivery/deliveryUi';
import { Skeleton } from '@/src/components/ui/skeleton';

const F = (n: string | number) => Math.round(Number(n)).toLocaleString('fr-FR');

const LivreursPage = () => {
  const { drivers, isLoading } = useDrivers();
  const { stats } = useDriverStats();
  const statById = useMemo(() => Object.fromEntries(stats.map((s) => [s.driver_id, s])), [stats]);

  const byVendor = useMemo(() => {
    const m = new Map<string, Driver[]>();
    for (const d of drivers) {
      const arr = m.get(d.vendor_name) ?? [];
      arr.push(d);
      m.set(d.vendor_name, arr);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [drivers]);

  const num = (v: number | null | undefined) => (v == null ? '—' : v);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-foreground">Livreurs (toutes boutiques)</h2>
        <p className="text-sm text-body">Lecture seule — chaque boutique gère ses propres livreurs.</p>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : drivers.length === 0 ? (
        <p className="rounded-2xl border border-[#eee] bg-white py-12 text-center text-sm text-body">Aucun livreur.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#eee] bg-white">
          <table className="w-full min-w-[920px] border-collapse">
            <thead className="border-b border-[#eee] bg-[#fafafa]">
              <tr>
                <th className={th}>Livreur</th>
                <th className={th}>Véhicule</th>
                <th className={`${th} text-right`}>Charge</th>
                <th className={`${th} text-right`}>Livrées 7j</th>
                <th className={`${th} text-right`}>Livrées 30j</th>
                <th className={`${th} text-right`}>Échecs 7j</th>
                <th className={`${th} text-right`}>Réussite</th>
                <th className={`${th} text-right`}>Délai moy.</th>
                <th className={`${th} text-right`}>Encaissé 7j</th>
                <th className={th}>Statut</th>
              </tr>
            </thead>
            <tbody>
              {byVendor.map(([vendorName, list]) => (
                <Fragment key={vendorName}>
                  <tr className="border-y border-[#eee] bg-[#f8f8f8]">
                    <td colSpan={10} className="px-3 py-2 text-sm font-bold text-foreground">{vendorName}</td>
                  </tr>
                  {list.map((d) => {
                    const s: DriverStat | undefined = statById[d.pkId];
                    return (
                      <tr key={d.pkId} className={`border-b border-[#f2f2f2] hover:bg-[#fafafa] ${!d.is_active ? 'opacity-55' : ''}`}>
                        <td className={td}>
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f4f4]">
                              <UserRound className="h-4 w-4 text-body" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{d.name}</p>
                              <p className="truncate text-xs text-body">{d.full_name || d.phone}</p>
                            </div>
                          </div>
                        </td>
                        <td className={td}><VehicleBadge type={d.vehicle_type} label={d.vehicle_type_display} /></td>
                        <td className={`${td} text-right font-bold text-foreground`}>{s?.active_load ?? 0}</td>
                        <td className={`${td} text-right`}>{num(s?.delivered_7d)}</td>
                        <td className={`${td} text-right`}>{num(s?.delivered_30d)}</td>
                        <td className={`${td} text-right ${s?.failed_7d ? 'text-discount' : ''}`}>{num(s?.failed_7d)}</td>
                        <td className={`${td} text-right`}>{s?.success_rate == null ? '—' : `${s.success_rate}%`}</td>
                        <td className={`${td} text-right`}>{s?.avg_hours_to_deliver == null ? '—' : `${s.avg_hours_to_deliver} h`}</td>
                        <td className={`${td} text-right`}>{s ? `${F(s.cod_collected_7d)} F` : '—'}</td>
                        <td className={td}>
                          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${d.is_active ? 'bg-[#1baf7a]/10 text-[#1baf7a]' : 'bg-[#f0f0f0] text-body'}`}>
                            {d.is_active ? 'Actif' : 'Inactif'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default LivreursPage;
