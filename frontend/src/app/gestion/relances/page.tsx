'use client';

import { useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import {
  useRelances, sendRelance, retrySweep,
  type RelanceRow, type FailedPaymentRow, type FailedSweepRow,
} from '@/src/hooks/useAdminAnalytics';
import { Skeleton } from '@/src/components/ui/skeleton';

const F = (n: number | null | undefined) => (n == null ? '—' : Math.round(n).toLocaleString('fr-FR'));
const D = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : '—';

function RelanceButton({ vendorId, lastReminded, onDone }: {
  vendorId: string; lastReminded: string | null; onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try { await sendRelance(vendorId); setDone(true); onDone(); } finally { setBusy(false); }
      }}
      className="inline-flex items-center gap-1.5 rounded-full bg-rose-brand px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-brand-dark disabled:opacity-60"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
      {done ? 'Relancé' : 'Relancer'}
      {!done && lastReminded && <span className="font-normal opacity-80">· {D(lastReminded)}</span>}
    </button>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[#eee] bg-white">
      <div className="flex items-center justify-between border-b border-[#f0f0f0] px-4 py-3">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${count ? 'bg-rose-brand/10 text-rose-brand' : 'bg-[#f0f0f0] text-body'}`}>
          {count}
        </span>
      </div>
      {count === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-body">Rien à signaler.</p>
      ) : (
        <div className="overflow-x-auto">{children}</div>
      )}
    </div>
  );
}

const th = 'px-4 py-2 text-left text-xs font-semibold text-body';
const td = 'px-4 py-2.5 text-sm text-foreground whitespace-nowrap';

const AdminRelancesPage = () => {
  const { data, isLoading, mutate } = useRelances();

  if (isLoading || !data) {
    return <div className="space-y-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-40" />)}</div>;
  }

  const contactRow = (r: RelanceRow, extra: React.ReactNode) => (
    <tr key={r.vendor_id} className="border-b border-[#f5f5f5] last:border-0">
      <td className={td}>
        <span className="font-medium">{r.name}</span>
        <span className="block text-xs text-body">{r.plan_name} · {F(r.price_month)} F/mois</span>
      </td>
      <td className={td}>
        <span className="text-xs text-body">{r.whatsapp || r.phone || r.email || '—'}</span>
      </td>
      {extra}
      <td className={`${td} text-right`}>
        <RelanceButton vendorId={r.vendor_id} lastReminded={r.last_reminded_at} onDone={() => mutate()} />
      </td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">Relances</h1>
        <p className="mt-1 text-sm text-body">Impayés, essais qui finissent, renouvellements, paiements échoués.</p>
      </div>

      <Section title="Impayés — boutique masquée" count={data.past_due.length}>
        <table className="w-full">
          <thead><tr className="border-b border-[#f0f0f0]">
            <th className={th}>Boutique</th><th className={th}>Contact</th>
            <th className={th}>En retard</th><th className={th}>Dernier paiement</th><th className={`${th} text-right`}>Action</th>
          </tr></thead>
          <tbody>
            {data.past_due.map((r) => contactRow(r, <>
              <td className={td}>{r.days_overdue != null ? `${r.days_overdue} j` : '—'} <span className="text-xs text-body">(fin {D(r.ended_at)})</span></td>
              <td className={td}>{D(r.last_payment_at)}</td>
            </>))}
          </tbody>
        </table>
      </Section>

      <Section title="Essais qui finissent sous 3 jours" count={data.trial_ending.length}>
        <table className="w-full">
          <thead><tr className="border-b border-[#f0f0f0]">
            <th className={th}>Boutique</th><th className={th}>Contact</th>
            <th className={th}>Fin d&apos;essai</th><th className={`${th} text-right`}>Action</th>
          </tr></thead>
          <tbody>
            {data.trial_ending.map((r) => contactRow(r, <>
              <td className={td}>{D(r.trial_ends_at)} <span className="text-xs text-body">({r.days_left} j)</span></td>
            </>))}
          </tbody>
        </table>
      </Section>

      <Section title="Renouvellements sous 7 jours" count={data.renewals_upcoming.length}>
        <table className="w-full">
          <thead><tr className="border-b border-[#f0f0f0]">
            <th className={th}>Boutique</th><th className={th}>Contact</th>
            <th className={th}>Expire le</th><th className={`${th} text-right`}>Action</th>
          </tr></thead>
          <tbody>
            {data.renewals_upcoming.map((r) => contactRow(r, <>
              <td className={td}>{D(r.paid_until)} <span className="text-xs text-body">({r.days_left} j)</span></td>
            </>))}
          </tbody>
        </table>
      </Section>

      <Section title="Paiements d'abonnement échoués (30 j)" count={data.failed_payments.length}>
        <table className="w-full">
          <thead><tr className="border-b border-[#f0f0f0]">
            <th className={th}>Boutique</th><th className={th}>Montant</th><th className={th}>Offre</th>
            <th className={th}>Statut</th><th className={th}>Date</th>
          </tr></thead>
          <tbody>
            {data.failed_payments.map((p: FailedPaymentRow) => (
              <tr key={p.id} className="border-b border-[#f5f5f5] last:border-0">
                <td className={td}>{p.vendor}</td>
                <td className={td}>{F(p.amount)} F</td>
                <td className={td}>{p.plan} · {p.billing_period === 'YEAR' ? 'annuel' : 'mensuel'}</td>
                <td className={td}><span className="text-discount">{p.status}</span></td>
                <td className={td}>{D(p.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Reversements de revenu échoués" count={data.failed_sweeps.length}>
        <table className="w-full">
          <thead><tr className="border-b border-[#f0f0f0]">
            <th className={th}>Boutique</th><th className={th}>Montant</th><th className={th}>Statut payout</th>
            <th className={th}>Erreur</th><th className={`${th} text-right`}>Action</th>
          </tr></thead>
          <tbody>
            {data.failed_sweeps.map((s: FailedSweepRow) => <SweepRow key={s.id} row={s} onDone={() => mutate()} />)}
          </tbody>
        </table>
      </Section>
    </div>
  );
};

function SweepRow({ row, onDone }: { row: FailedSweepRow; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <tr className="border-b border-[#f5f5f5] last:border-0">
      <td className={td}>{row.vendor}</td>
      <td className={td}>{F(row.amount)} F</td>
      <td className={td}><span className="text-discount">{row.payout_status}</span></td>
      <td className={`${td} max-w-xs truncate text-xs text-body`}>{row.payout_error || '—'}</td>
      <td className={`${td} text-right`}>
        <button
          type="button"
          disabled={busy}
          onClick={async () => { setBusy(true); try { await retrySweep(row.id); onDone(); } finally { setBusy(false); } }}
          className="inline-flex items-center gap-1.5 rounded-full border border-foreground/20 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-[#f7f7f7] disabled:opacity-60"
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Réessayer
        </button>
      </td>
    </tr>
  );
}

export default AdminRelancesPage;
