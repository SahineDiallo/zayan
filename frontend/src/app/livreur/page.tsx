'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { STATUS_LABEL, STATUS_STYLE } from '@/src/hooks/useDelivery';
import { DRIVER_GROUPS, driverGroup, type DriverDelivery } from '@/src/lib/livreur/driverSpace';
import PageLoading from '@/src/components/PageLoading';

export default function DriverHomePage() {
  const [rows, setRows] = useState<DriverDelivery[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient.get<DriverDelivery[]>('/livreur/livraisons/').then(
      setRows,
      (e) => setError(extractErrorMessage(e, 'Impossible de charger vos livraisons.')),
    );
  }, []);

  if (error) return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>;
  if (!rows) return <PageLoading />;
  if (!rows.length) {
    return <p className="py-10 text-center text-gray-600">Aucune livraison pour le moment. La boutique vous assignera les prochaines.</p>;
  }
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-gray-900">Mes livraisons</h1>
      {DRIVER_GROUPS.map(({ key, label }) => {
        const list = rows.filter((d) => driverGroup(d.status) === key);
        if (!list.length) return null;
        return (
          <section key={key} aria-labelledby={`groupe-${key}`}>
            <h2 id={`groupe-${key}`} className="mb-2 text-sm font-semibold text-gray-600">
              {label} ({list.length})
            </h2>
            <ul className="space-y-2">
              {list.map((d) => (
                <li key={d.id}>
                  <Link
                    href={`/livreur/livraisons/${d.id}`}
                    className="flex items-center gap-3 rounded-xl border border-black/10 bg-white p-4 hover:border-black/25"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-gray-900">{d.customer_name}</p>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-gray-600">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        {d.quartier || 'Quartier non précisé'}, {d.vendor_name}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[d.status]}`}>
                      {STATUS_LABEL[d.status]}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
