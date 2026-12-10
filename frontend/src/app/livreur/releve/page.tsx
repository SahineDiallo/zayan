'use client';

import { useState } from 'react';
import { useMyStatements } from '@/src/hooks/useDelivery';
import { periodLabel, periodRange } from '@/src/lib/livreur/periods';
import { PeriodPicker, francs } from '@/src/components/delivery/PeriodPicker';
import PageLoading from '@/src/components/PageLoading';
import { extractErrorMessage } from '@/src/lib/errors';

function Line({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-gray-600">{label}</span>
      <span className={`tabular-nums ${strong ? 'font-semibold text-gray-900' : 'text-gray-900'}`}>{value}</span>
    </div>
  );
}

/** Relevé du livreur, en lecture seule : un bloc par boutique. */
export default function MyStatementPage() {
  const [range, setRange] = useState(() => periodRange('month'));
  const { statements, error, isLoading } = useMyStatements(range.start, range.end);

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-gray-900">Mon relevé</h1>
      <PeriodPicker {...range} onChange={setRange} />
      {error ? (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{extractErrorMessage(error, 'Impossible de charger votre relevé.')}</p>
      ) : isLoading ? (
        <PageLoading />
      ) : (
        statements.map((s) => (
          <section key={s.driver.id} className="rounded-xl border border-black/10 bg-white p-4">
            <h2 className="font-semibold text-gray-900">{s.driver.vendor_name}</h2>
            <p className="mb-2 text-sm text-gray-600">{periodLabel(s.start, s.end)}</p>
            <Line label="Livraisons faites" value={s.delivered} />
            <Line label="Livraisons échouées" value={s.failed} />
            <Line label="Argent encaissé" value={francs(s.cash_collected)} />
            <Line label="Remis à la boutique" value={francs(s.cash_remitted)} />
            <Line label="À remettre (toutes dates)" value={francs(s.cash_to_remit_total)} strong />
            {s.driver.pay_mode !== 'NONE' && (
              <>
                <hr className="my-2 border-black/10" />
                {s.driver.pay_mode === 'DAILY' && <Line label="Jours travaillés" value={s.worked_days} />}
                <Line label="Paie due" value={francs(s.pay_due)} />
                <Line label="Paie reçue" value={francs(s.pay_paid)} />
                <Line label="Reste à recevoir" value={francs(s.pay_remaining)} strong />
              </>
            )}
          </section>
        ))
      )}
    </div>
  );
}
