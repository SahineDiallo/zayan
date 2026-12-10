'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, Loader2, MapPin, Phone } from 'lucide-react';
import {
  useDeliveries, useDrivers, assignDelivery, bulkAssignDeliveries, setDeliveryStatus,
  nextDeliveryStatus, STATUS_LABEL,
  type Delivery, type Driver,
} from '@/src/hooks/useDelivery';
import {
  QuartierTag, StatusPill, th, td,
} from '@/src/components/delivery/deliveryUi';
import Select from '@/src/components/ui/select';
import { Skeleton } from '@/src/components/ui/skeleton';
import { extractErrorMessage } from '@/src/lib/errors';

const F = (n: string | number) => Math.round(Number(n)).toLocaleString('fr-FR');
const COLS = 8;

const FILTERS = [
  { key: 'open', label: 'À traiter' },
  { key: 'UNASSIGNED', label: 'À assigner' },
  { key: 'OUT_FOR_DELIVERY', label: 'En livraison' },
  { key: 'DELIVERED', label: 'Livrées' },
  { key: 'FAILED', label: 'Échecs' },
  { key: '', label: 'Toutes' },
];

const LivraisonsPage = () => {
  const [filter, setFilter] = useState('open');
  const [quartier, setQuartier] = useState('');
  const [driver, setDriver] = useState('');
  const [search, setSearch] = useState('');
  const { deliveries, isLoading, refresh } = useDeliveries({
    status: filter === 'open' ? 'open' : filter, search, driver,
  });
  const { drivers } = useDrivers();
  const activeDrivers = useMemo(() => drivers.filter((d) => d.is_active), [drivers]);

  const allQuartiers = useMemo(
    () => [...new Set(deliveries.map((d) => d.quartier || d.order.shipping_quartier).filter(Boolean))].sort(),
    [deliveries],
  );

  const [bulkDriver, setBulkDriver] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  const rows = useMemo(() => {
    const order: Record<string, number> = {
      UNASSIGNED: 0, PREPARING: 1, ASSIGNED: 2, PICKED_UP: 3, OUT_FOR_DELIVERY: 4, FAILED: 5, DELIVERED: 6, CANCELLED: 7,
    };
    return deliveries
      .filter((d) => !quartier || (d.quartier || d.order.shipping_quartier) === quartier)
      .sort((a, b) => {
        const qa = a.quartier || a.order.shipping_quartier || '';
        const qb = b.quartier || b.order.shipping_quartier || '';
        if (qa !== qb) return qa.localeCompare(qb);
        return (order[a.status] ?? 9) - (order[b.status] ?? 9) || b.created_at.localeCompare(a.created_at);
      });
  }, [deliveries, quartier]);

  const bulkTarget = drivers.find((d) => d.pkId === bulkDriver);
  const bulkAssignable = bulkTarget
    ? rows.filter((d) => d.vendor_id === bulkTarget.vendor_id && d.status !== 'DELIVERED' && d.status !== 'FAILED' && d.status !== 'CANCELLED')
    : [];
  const bulkAssign = async () => {
    if (bulkAssignable.length === 0) return;
    setBulkBusy(true);
    try { await bulkAssignDeliveries(bulkAssignable.map((d) => d.pkId), bulkDriver); refresh(); }
    finally { setBulkBusy(false); setBulkDriver(''); }
  };

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-bold text-foreground">Livraisons</h2>
        <p className="text-sm text-body">
          Toutes boutiques confondues. « Livrée » déclenche le paiement de ce vendeur.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" onClick={() => setFilter(f.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === f.key ? 'bg-rose-brand text-white' : 'bg-[#f4f4f4] text-body hover:bg-[#ededed]'}`}>
            {f.label}
          </button>
        ))}
        <Select value={quartier} onChange={(e) => setQuartier(e.target.value)}
          wrapperClassName="w-[160px]" className="h-8 rounded-full text-xs">
          <option value="">Tous les quartiers</option>
          {allQuartiers.map((q) => <option key={q} value={q}>{q}</option>)}
        </Select>
        <Select value={driver} onChange={(e) => setDriver(e.target.value)}
          wrapperClassName="w-[200px]" className="h-8 rounded-full text-xs">
          <option value="">Tous les livreurs</option>
          {drivers.map((d) => (
            <option key={d.pkId} value={d.pkId}>{d.vendor_name} · {d.name}{d.is_active ? '' : ' (inactif)'}</option>
          ))}
        </Select>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="N° / client / téléphone"
          className="ml-auto h-8 w-56 rounded-full border border-[#e0e0e0] px-3 text-xs outline-none focus:border-rose-brand" />
      </div>

      {/* bulk-assign the current view to one livreur (its own boutique's deliveries) */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#eee] bg-[#fafafa] px-3 py-2">
        <span className="text-xs text-body">
          Assigner en masse{quartier ? ` · ${quartier}` : ''}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <Select value={bulkDriver} onChange={(e) => setBulkDriver(e.target.value)}
            wrapperClassName="w-[220px]" className="h-8 text-xs">
            <option value="">Choisir un livreur…</option>
            {activeDrivers.map((d) => <option key={d.pkId} value={d.pkId}>{d.vendor_name} · {d.name}</option>)}
          </Select>
          <button type="button" onClick={bulkAssign} disabled={bulkAssignable.length === 0 || bulkBusy}
            className="rounded-full bg-rose-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-brand-dark disabled:opacity-50">
            {bulkBusy ? '…' : `Assigner ${bulkAssignable.length}`}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-[#eee] bg-white py-12 text-center text-sm text-body">Aucune livraison.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#eee] bg-white">
          <table className="w-full min-w-[960px] border-collapse">
            <thead className="border-b border-[#eee] bg-[#fafafa]">
              <tr>
                <th className={th}>Commande</th>
                <th className={th}>Client</th>
                <th className={th}>Quartier</th>
                <th className={th}>Boutique</th>
                <th className={th}>Livreur</th>
                <th className={th}>Statut</th>
                <th className={`${th} text-right`}>Montant</th>
                <th className={`${th} text-right`}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f2f2]">
              {rows.map((d) => <Row key={d.pkId} d={d} drivers={activeDrivers} onChanged={refresh} />)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

function Row({ d, drivers, onChanged }: { d: Delivery; drivers: Driver[]; onChanged: () => void }) {
  const vendorDrivers = drivers.filter((dr) => dr.vendor_id === d.vendor_id);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [recipient, setRecipient] = useState(d.recipient_name);
  const [proof, setProof] = useState<File | null>(null);
  const [codDone, setCodDone] = useState(d.cod_collected);
  const [failReason, setFailReason] = useState('');

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); onChanged(); }
    catch (e) { setErr(extractErrorMessage(e, 'Action impossible.')); }
    finally { setBusy(false); }
  };
  const ns = nextDeliveryStatus(d.status);
  const advance = () => {
    if (!ns) return;
    if (ns === 'DELIVERED') {
      run(() => setDeliveryStatus(d.pkId, 'DELIVERED', { recipient_name: recipient, proof_photo: proof, cod_collected: codDone }));
    } else {
      run(() => setDeliveryStatus(d.pkId, ns));
    }
  };

  return (
    <>
      <tr className="hover:bg-[#fafafa]">
        <td className={td}>
          <button type="button" onClick={() => setOpen((v) => !v)} className="text-left font-medium text-foreground">
            {d.order.order_number}
          </button>
        </td>
        <td className={td}>
          <span className="text-foreground">{d.order.customer_name}</span>
          <span className="block text-xs text-body">{d.order.customer_phone}</span>
        </td>
        <td className={td}><QuartierTag name={d.quartier || d.order.shipping_quartier} /></td>
        <td className={`${td} text-rose-brand`}>{d.vendor_name}</td>
        <td className={td}>
          {vendorDrivers.length === 0 ? (
            <span className="text-xs text-body">aucun livreur</span>
          ) : (
            <Select value={d.driver?.pkId ?? ''} disabled={busy || d.status === 'DELIVERED'}
              onChange={(e) => e.target.value && run(() => assignDelivery(d.pkId, e.target.value))}
              wrapperClassName="w-[150px]" className="h-8 text-xs">
              <option value="">Livreur…</option>
              {vendorDrivers.map((dr) => <option key={dr.pkId} value={dr.pkId}>{dr.name}</option>)}
            </Select>
          )}
        </td>
        <td className={td}><StatusPill status={d.status} /></td>
        <td className={`${td} text-right whitespace-nowrap`}>
          {F(d.vendor_total)} F
          {d.order.payment_status === 'PAID' && (
            <span className="block text-[11px] font-semibold text-[#1baf7a]">payé</span>
          )}
        </td>
        <td className={`${td} text-right whitespace-nowrap`}>
          {d.status !== 'DELIVERED' && ns ? (
            <button type="button" onClick={advance} disabled={busy || (d.status === 'UNASSIGNED' && !d.driver)}
              className="inline-flex items-center gap-1 rounded-full bg-rose-brand px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-brand-dark disabled:opacity-50">
              {busy && <Loader2 className="h-3 w-3 animate-spin" />}
              {ns === 'DELIVERED' ? 'Livrer' : STATUS_LABEL[ns]}
            </button>
          ) : d.status === 'DELIVERED' ? (
            <span className="text-[11px] font-medium text-[#1baf7a]">Livrée</span>
          ) : null}
          <button type="button" onClick={() => setOpen((v) => !v)} className="ml-1 align-middle text-body">
            <ChevronDown className={`inline h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </td>
      </tr>

      {open && (
        <tr className="bg-[#fafafa]">
          <td colSpan={COLS} className="px-4 py-3">
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-body">
                <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{d.order.shipping_address}, {d.order.shipping_city}</span>
                <a href={`tel:${d.order.customer_phone}`} className="flex items-center gap-1.5 hover:text-rose-brand"><Phone className="h-4 w-4" />{d.order.customer_phone}</a>
                <span>À encaisser : <b className="text-foreground">{F(d.cod_amount)} F</b></span>
              </div>
              {d.status === 'OUT_FOR_DELIVERY' && (
                <div className="grid gap-2 rounded-lg bg-white p-2.5 sm:grid-cols-2">
                  <input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Reçu par"
                    className="h-8 rounded-md border border-[#e0e0e0] px-2.5 text-sm outline-none focus:border-rose-brand" />
                  <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-[#e0e0e0] px-2.5 text-xs text-body">
                    {proof ? '1 photo' : 'Photo de preuve'}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-body sm:col-span-2">
                    <input type="checkbox" checked={codDone} onChange={(e) => setCodDone(e.target.checked)} className="h-4 w-4 accent-black" />
                    Frais de livraison encaissés
                  </label>
                </div>
              )}
              {d.proof_photo && (
                <a href={d.proof_photo} target="_blank" rel="noreferrer" className="text-xs font-medium text-rose-brand hover:underline">Voir la preuve</a>
              )}
              {d.recipient_name && <p className="text-xs text-body">Reçu par : {d.recipient_name}</p>}
              {d.failure_reason && <p className="text-xs text-discount">Échec : {d.failure_reason}</p>}
              {err && <p className="text-xs text-discount">{err}</p>}
              {d.status === 'OUT_FOR_DELIVERY' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input value={failReason} onChange={(e) => setFailReason(e.target.value)} placeholder="Motif de l'échec"
                    className="h-8 w-44 rounded-md border border-[#e0e0e0] px-2.5 text-xs outline-none" />
                  <button type="button" disabled={busy || !failReason.trim()}
                    onClick={() => run(() => setDeliveryStatus(d.pkId, 'FAILED', { failure_reason: failReason }))}
                    className="rounded-full border border-discount/40 px-3 py-1.5 text-xs font-semibold text-discount disabled:opacity-50">
                    Marquer en échec
                  </button>
                </div>
              )}
              {d.status === 'DELIVERED' && d.delivered_at && (
                <p className="text-xs font-medium text-[#1baf7a]">
                  Livrée le {new Date(d.delivered_at).toLocaleString('fr-FR')} — paiement {d.vendor_name} déclenché.
                </p>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default LivraisonsPage;
