'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { payDriver, remitCash, useDriverStatement, type DriverStatement } from '@/src/hooks/useDelivery';
import { isoDate, periodLabel, periodRange, proposedPay } from '@/src/lib/livreur/periods';
import { PeriodPicker, francs } from '@/src/components/delivery/PeriodPicker';
import { th, td } from '@/src/components/delivery/deliveryUi';
import { Skeleton } from '@/src/components/ui/skeleton';
import { extractErrorMessage } from '@/src/lib/errors';
import { vendorHref } from '@/src/lib/shopUrl';

const box = 'rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4';
const input = 'h-9 w-full rounded-md border border-cockpit-outline-variant/40 px-3 text-sm outline-none focus:border-cockpit-primary-container';
const METHODS = [{ value: 'CASH', label: 'Espèces' }, { value: 'WAVE', label: 'Wave' }, { value: 'TRANSFER', label: 'Virement' }];

function Line({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-cockpit-on-surface-variant">{label}</span>
      <span className={`tabular-nums ${strong ? 'font-bold text-cockpit-on-surface' : 'text-cockpit-on-surface'}`}>{value}</span>
    </div>
  );
}

function PayForm({ s, onDone }: { s: DriverStatement; onDone: () => void }) {
  const rate = Number(s.driver.pay_rate);
  const [days, setDays] = useState(String(s.worked_days));
  const proposal = (d: string) => proposedPay({
    mode: s.driver.pay_mode, rate, days: Number(d) || 0, due: Number(s.pay_due), paid: Number(s.pay_paid),
  });
  const [amount, setAmount] = useState(String(proposal(days)));
  const [day, setDay] = useState(isoDate(new Date()));
  const [method, setMethod] = useState('CASH');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async () => {
    if (!(Number(amount) > 0)) { setMsg({ ok: false, text: 'Indiquez un montant.' }); return; }
    setBusy(true); setMsg(null);
    try {
      await payDriver(s.driver.id, { amount: Number(amount), date: day, payment_method: method, start: s.start, end: s.end });
      setMsg({ ok: true, text: 'Paie enregistrée dans vos dépenses (catégorie Livreurs).' });
      setAmount('');
      onDone();
    } catch (e) {
      setMsg({ ok: false, text: extractErrorMessage(e, 'Impossible d’enregistrer la paie.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={box} aria-labelledby="payer">
      <h2 id="payer" className="font-semibold text-cockpit-on-surface">Payer {s.driver.name}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {s.driver.pay_mode === 'DAILY' && (
          <label className="text-xs font-semibold text-cockpit-on-surface-variant">
            Jours travaillés ({francs(rate)} par jour)
            <input inputMode="numeric" value={days} className={`${input} mt-1`}
              onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); setDays(v); setAmount(String(proposal(v))); }} />
          </label>
        )}
        <label className="text-xs font-semibold text-cockpit-on-surface-variant">
          Montant (F)
          <input inputMode="numeric" value={amount} className={`${input} mt-1`}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label className="text-xs font-semibold text-cockpit-on-surface-variant">
          Date du paiement
          <input type="date" value={day} className={`${input} mt-1`} onChange={(e) => setDay(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-cockpit-on-surface-variant">
          Moyen de paiement
          <select value={method} className={`${input} mt-1 bg-white`} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </label>
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${msg.ok ? 'text-green-700' : 'text-cockpit-error'}`}>{msg.text}</p>}
      <button type="button" onClick={submit} disabled={busy}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-cockpit-primary-container px-5 py-2 text-sm font-semibold text-white hover:bg-cockpit-primary disabled:opacity-60">
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        Enregistrer la paie
      </button>
    </section>
  );
}

function CashTable({ s, onDone }: { s: DriverStatement; onDone: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rows = s.deliveries;

  const mark = async (ids: string[], remitted: boolean) => {
    setBusy(true); setErr(null);
    try {
      await remitCash(ids, remitted);
      setPicked([]);
      onDone();
    } catch (e) {
      setErr(extractErrorMessage(e, 'Impossible de noter l’argent reçu.'));
    } finally {
      setBusy(false);
    }
  };

  if (rows.length === 0) return <p className="text-sm text-cockpit-on-surface-variant">Aucune livraison faite sur cette période.</p>;
  return (
    <section className="space-y-2" aria-labelledby="argent">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="argent" className="font-semibold text-cockpit-on-surface">Livraisons faites</h2>
        <button type="button" disabled={busy || picked.length === 0} onClick={() => mark(picked, true)}
          className="rounded-full bg-cockpit-primary-container px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Argent reçu{picked.length ? ` (${picked.length})` : ''}
        </button>
      </div>
      {err && <p role="alert" className="text-sm text-cockpit-error">{err}</p>}
      <div className="overflow-x-auto rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest">
        <table className="w-full min-w-[620px] border-collapse">
          <thead>
            <tr className="border-b border-cockpit-outline-variant/30">
              <th className={th}><span className="sr-only">Choisir</span></th>
              <th className={th}>Commande</th>
              <th className={th}>Livrée le</th>
              <th className={`${th} text-right`}>Frais</th>
              <th className={`${th} text-right`}>Argent encaissé</th>
              <th className={th}>Remis à la boutique</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const owed = !d.remitted && Number(d.cash) > 0;
              return (
                <tr key={d.id} className="border-b border-cockpit-outline-variant/20 last:border-0">
                  <td className={td}>
                    {owed && (
                      <input type="checkbox" aria-label={`Argent reçu pour la commande ${d.order_number}`}
                        checked={picked.includes(d.id)} className="h-4 w-4 accent-cockpit-primary-container"
                        onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id)))} />
                    )}
                  </td>
                  <td className={td}>{d.order_number}</td>
                  <td className={td}>{new Date(d.delivered_at).toLocaleDateString('fr-FR')}</td>
                  <td className={`${td} text-right tabular-nums`}>{francs(d.fee)}</td>
                  <td className={`${td} text-right tabular-nums`}>{francs(d.cash)}</td>
                  <td className={td}>
                    {d.remitted ? (
                      <span className="inline-flex items-center gap-2">
                        Oui
                        <button type="button" disabled={busy} onClick={() => mark([d.id], false)}
                          className="text-xs text-cockpit-on-surface-variant underline hover:text-cockpit-on-surface">
                          Annuler
                        </button>
                      </span>
                    ) : Number(d.cash) > 0 ? 'Non' : 'Rien à remettre'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Statement() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const [range, setRange] = useState(() => {
    const start = params.get('start'); const end = params.get('end');
    return start && end ? { start, end } : periodRange('month');
  });
  const { statement: s, error, isLoading, refresh } = useDriverStatement(id, range.start, range.end);

  return (
    <div className="max-w-4xl space-y-5 font-cockpit-body">
      <Link href={vendorHref('/vendeur/livraisons')} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Livraisons
      </Link>
      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{extractErrorMessage(error, 'Impossible de charger le relevé.')}</p>
      ) : isLoading || !s ? (
        <Skeleton className="h-64" />
      ) : (
        <>
          <div>
            <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Relevé de {s.driver.name}</h1>
            <p className="mt-1 text-sm text-cockpit-on-surface-variant">
              {periodLabel(s.start, s.end)}. Paie : {s.driver.pay_mode === 'NONE' ? 'non suivie' : `${s.driver.pay_mode_display.toLowerCase()}, ${francs(s.driver.pay_rate)}`}.
            </p>
          </div>
          <PeriodPicker {...range} onChange={setRange} />
          <div className="grid gap-3 md:grid-cols-3">
            <div className={box}>
              <h2 className="mb-1 font-semibold text-cockpit-on-surface">Livraisons</h2>
              <Line label="Livrées" value={s.delivered} />
              <Line label="Échouées" value={s.failed} />
              <Line label="En cours maintenant" value={s.in_progress} />
              <Line label="Frais de livraison" value={francs(s.fees)} strong />
            </div>
            <div className={box}>
              <h2 className="mb-1 font-semibold text-cockpit-on-surface">Argent encaissé</h2>
              <Line label="Encaissé à la porte" value={francs(s.cash_collected)} />
              <Line label="Remis à la boutique" value={francs(s.cash_remitted)} />
              <Line label="À remettre (période)" value={francs(s.cash_to_remit)} />
              <Line label="À remettre (toutes dates)" value={francs(s.cash_to_remit_total)} strong />
            </div>
            <div className={box}>
              <h2 className="mb-1 font-semibold text-cockpit-on-surface">Paie</h2>
              {s.driver.pay_mode === 'NONE' ? (
                <p className="text-sm text-cockpit-on-surface-variant">Choisissez un mode de paie dans la fiche du livreur (onglet Livreurs) pour calculer ce qui lui est dû.</p>
              ) : (
                <>
                  {s.driver.pay_mode === 'DAILY' && <Line label="Jours travaillés" value={s.worked_days} />}
                  <Line label="Due" value={francs(s.pay_due)} />
                  <Line label="Payée" value={francs(s.pay_paid)} />
                  <Line label="Reste à payer" value={francs(s.pay_remaining)} strong />
                </>
              )}
            </div>
          </div>
          <PayForm key={`${s.start}-${s.end}`} s={s} onDone={refresh} />
          <CashTable key={`${s.start}-${s.end}`} s={s} onDone={refresh} />
        </>
      )}
    </div>
  );
}

export default function DriverStatementPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <Statement />
    </Suspense>
  );
}
