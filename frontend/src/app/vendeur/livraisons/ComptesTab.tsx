'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useDeliveryAccounts } from '@/src/hooks/useDelivery';
import { periodLabel, periodRange } from '@/src/lib/livreur/periods';
import { PeriodPicker, francs } from '@/src/components/delivery/PeriodPicker';
import { th, td } from '@/src/components/delivery/deliveryUi';
import { Skeleton } from '@/src/components/ui/skeleton';
import { extractErrorMessage } from '@/src/lib/errors';
import { vendorHref } from '@/src/lib/shopUrl';

function Total({ label, hint, value }: { label: string; hint: string; value: string }) {
  return (
    <div className="rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4">
      <p className="text-sm font-semibold text-cockpit-on-surface">{label}</p>
      <p className="mt-1 font-cockpit-display text-2xl font-bold tabular-nums text-cockpit-on-surface">{francs(value)}</p>
      <p className="mt-1 text-xs text-cockpit-on-surface-variant">{hint}</p>
    </div>
  );
}

/** Comptes des livraisons de la boutique : frais encaissés, coût des livreurs
 * et une ligne par livreur, qui mène à son relevé. */
export default function ComptesTab({ vendorId }: { vendorId: string }) {
  const [range, setRange] = useState(() => periodRange('month'));
  const { accounts, error, isLoading } = useDeliveryAccounts(vendorId, range.start, range.end);
  const query = `?start=${range.start}&end=${range.end}`;

  return (
    <div className="space-y-4">
      <PeriodPicker {...range} onChange={setRange} />
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {extractErrorMessage(error, 'Impossible de charger les comptes.')}
        </p>
      ) : isLoading || !accounts ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Total label="Frais de livraison" value={accounts.fees}
              hint={`Livraisons faites ${periodLabel(accounts.start, accounts.end)}`} />
            <Total label="Coût des livreurs" value={accounts.drivers_cost} hint="Paies enregistrées dans vos dépenses" />
            <Total label="Résultat des livraisons" value={accounts.result} hint="Frais de livraison moins coût des livreurs" />
          </div>
          {accounts.drivers.length === 0 ? (
            <p className="text-sm text-cockpit-on-surface-variant">Aucun livreur sur cette période. Ajoutez-en dans l’onglet Livreurs.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest">
              <table className="w-full min-w-[760px] border-collapse">
                <thead>
                  <tr className="border-b border-cockpit-outline-variant/30">
                    <th className={th}>Livreur</th>
                    <th className={th}>Paie</th>
                    <th className={`${th} text-right`}>Livrées</th>
                    <th className={`${th} text-right`}>Frais</th>
                    <th className={`${th} text-right`}>Paie due</th>
                    <th className={`${th} text-right`}>Payé</th>
                    <th className={`${th} text-right`}>Reste à payer</th>
                    <th className={`${th} text-right`}>Argent à remettre</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.drivers.map((r) => (
                    <tr key={r.id} className="border-b border-cockpit-outline-variant/20 last:border-0">
                      <td className={td}>
                        <Link href={vendorHref(`/vendeur/livraisons/livreurs/${r.id}${query}`)}
                          className="font-semibold text-cockpit-primary-container hover:underline">
                          {r.name}
                        </Link>
                      </td>
                      <td className={td}>{r.pay_mode_display}</td>
                      <td className={`${td} text-right tabular-nums`}>{r.delivered}</td>
                      <td className={`${td} text-right tabular-nums`}>{francs(r.fees)}</td>
                      <td className={`${td} text-right tabular-nums`}>{francs(r.pay_due)}</td>
                      <td className={`${td} text-right tabular-nums`}>{francs(r.pay_paid)}</td>
                      <td className={`${td} text-right tabular-nums`}>{francs(r.pay_remaining)}</td>
                      <td className={`${td} text-right tabular-nums`}>{francs(r.cash_to_remit_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-cockpit-on-surface-variant">
            « Argent à remettre » compte toutes les dates : ce que le livreur a encaissé à la porte et pas encore rendu à la boutique.
          </p>
        </>
      )}
    </div>
  );
}
