// Comparatif complet des offres, lu depuis l'API (champ `comparison` : mêmes
// libellés, même ordre pour chaque offre). Un <details> : s'ouvre sans
// JavaScript ; sur téléphone, le tableau défile seul, première colonne fixe.

import { Check, Plus } from 'lucide-react';
import type { Plan } from '@/src/hooks/usePlans';

function Cell({ value }: { value: string }) {
  if (value === 'Oui') {
    return (
      <>
        <Check className="h-4 w-4 text-zayan" aria-hidden />
        <span className="sr-only">Oui</span>
      </>
    );
  }
  if (value === '—') {
    return (
      <>
        <span className="text-neutral-400" aria-hidden>—</span>
        <span className="sr-only">Non inclus</span>
      </>
    );
  }
  return <>{value}</>;
}

export default function PlanComparison({ plans }: { plans: Plan[] }) {
  const labels = plans[0]?.comparison.map((row) => row.label) ?? [];
  if (labels.length === 0) return null;
  return (
    <details className="group mt-12 rounded-3xl bg-white ring-1 ring-neutral-200">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-3xl px-6 py-4 text-[17px] font-semibold text-neutral-950 focus-visible:outline-2 focus-visible:outline-zayan [&::-webkit-details-marker]:hidden">
        Comparer les offres en détail
        <Plus className="h-5 w-5 shrink-0 text-zayan transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden />
      </summary>
      <div className="relative overflow-x-auto rounded-b-3xl border-t border-neutral-200">
        <table className="w-full min-w-[46rem] border-collapse text-left text-[15px]">
          <caption className="sr-only">Ce que contient chaque offre Zayan</caption>
          <thead>
            <tr className="border-b border-neutral-200">
              <th scope="col" className="sticky left-0 z-10 w-36 bg-white px-4 py-3 font-semibold text-neutral-500">
                Inclus
              </th>
              {plans.map((plan) => (
                <th
                  key={plan.code}
                  scope="col"
                  className={`px-4 py-3 font-bold ${plan.recommended ? 'text-zayan' : 'text-neutral-950'}`}
                >
                  {plan.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {labels.map((label, i) => (
              <tr key={label}>
                <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-3 font-medium text-neutral-700">
                  {label}
                </th>
                {plans.map((plan) => (
                  <td key={plan.code} className="px-4 py-3 text-neutral-800">
                    <Cell value={plan.comparison[i]?.value ?? '—'} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
