'use client';

import { useState } from 'react';
import { usePayments } from '@/src/hooks/useAdminAnalytics';
import { Skeleton } from '@/src/components/ui/skeleton';

const F = (n: number | null | undefined) => (n == null ? '—' : Math.round(n).toLocaleString('fr-FR'));
const D = (s: string | null) =>
  s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' }) : '—';

const STATUS_CLS: Record<string, string> = {
  COMPLETED: 'text-[#1baf7a]',
  PENDING: 'text-amber-600',
  FAILED: 'text-discount',
  CANCELLED: 'text-body',
};

const PAGE = 50;
const th = 'px-3 py-2 text-left text-xs font-semibold text-body whitespace-nowrap';
const td = 'px-3 py-2.5 text-sm text-foreground whitespace-nowrap';

const AdminPaiementsPage = () => {
  const [status, setStatus] = useState('');
  const [plan, setPlan] = useState('');
  const [offset, setOffset] = useState(0);
  const { data, isLoading } = usePayments({ status, plan, limit: PAGE, offset });

  const rows = data?.results ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Paiements d&apos;abonnement</h1>
        <p className="mt-1 text-sm text-body">{total} paiement{total > 1 ? 's' : ''} — collecte &amp; reversement.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }}
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm">
          <option value="">Tous statuts</option>
          {['COMPLETED', 'PENDING', 'FAILED', 'CANCELLED'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={plan} onChange={(e) => { setPlan(e.target.value); setOffset(0); }}
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm">
          <option value="">Toutes offres</option>
          {['LINGUERE', 'DALINCOR', 'WURUS'].map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#eee] bg-white">
        {isLoading ? (
          <div className="p-4 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-body">Aucun paiement.</p>
        ) : (
          <table className="w-full">
            <thead><tr className="border-b border-[#f0f0f0]">
              <th className={th}>Date</th><th className={th}>Boutique</th><th className={th}>Offre</th>
              <th className={th}>Montant</th><th className={th}>Statut</th><th className={th}>Reversement</th>
              <th className={th}>Période</th><th className={th}>Txn Wave</th>
            </tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-b border-[#f5f5f5] last:border-0">
                  <td className={td}>{D(p.paid_at ?? p.created_at)}</td>
                  <td className={td}>{p.vendor}{p.is_renewal && <span className="ml-1 text-xs text-body">(renouv.)</span>}</td>
                  <td className={td}>{p.plan} · {p.billing_period === 'YEAR' ? 'an' : 'mois'}</td>
                  <td className={td}>{F(p.amount)} F</td>
                  <td className={`${td} font-medium ${STATUS_CLS[p.status] ?? ''}`}>{p.status}</td>
                  <td className={`${td} ${STATUS_CLS[p.payout_status] ?? ''}`}>
                    {p.payout_status}{p.payout_msisdn && <span className="block text-xs text-body">→ {p.payout_msisdn}</span>}
                  </td>
                  <td className={`${td} text-xs text-body`}>{D(p.period_start)} → {D(p.period_end)}</td>
                  <td className={`${td} text-xs text-body`}>{p.wave_transaction_id || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {total > PAGE && (
        <div className="flex items-center justify-between text-sm">
          <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}
            className="rounded-md border border-[#e0e0e0] px-3 py-1.5 disabled:opacity-50">Précédent</button>
          <span className="text-body">{offset + 1}–{Math.min(offset + PAGE, total)} / {total}</span>
          <button type="button" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}
            className="rounded-md border border-[#e0e0e0] px-3 py-1.5 disabled:opacity-50">Suivant</button>
        </div>
      )}
    </div>
  );
};

export default AdminPaiementsPage;
