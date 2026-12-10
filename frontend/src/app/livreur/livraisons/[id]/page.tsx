'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ArrowLeft, MessageCircle, Phone } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { formatMoney } from '@/src/lib/receipt/receipt';
import { STATUS_LABEL, STATUS_STYLE } from '@/src/hooks/useDelivery';
import {
  canFinish, nextDriverStep, whatsappLink, type DriverDelivery, type DriverStatus,
} from '@/src/lib/livreur/driverSpace';
import PageLoading from '@/src/components/PageLoading';

const primary = 'w-full min-h-12 rounded-xl bg-brand-primary px-4 font-semibold text-white disabled:opacity-60';
const secondary = 'w-full min-h-12 rounded-xl border border-black/15 bg-white px-4 font-semibold text-gray-900 disabled:opacity-60';
const field = 'mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-base';

export default function DriverDeliveryPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<DriverDelivery | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<'none' | 'delivered' | 'failed'>('none');
  const [recipient, setRecipient] = useState('');
  const [cashTaken, setCashTaken] = useState(true);
  const [reason, setReason] = useState('');

  useEffect(() => {
    apiClient.get<DriverDelivery>(`/livreur/livraisons/${id}/`).then(
      setD,
      (e) => setError(extractErrorMessage(e, 'Livraison introuvable.')),
    );
  }, [id]);

  const send = async (status: DriverStatus, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setError(null);
    try {
      setD(await apiClient.post<DriverDelivery>(`/livreur/livraisons/${id}/etape/`, { status, ...extra }));
      setForm('none');
    } catch (e) {
      setError(extractErrorMessage(e, "Impossible d'enregistrer cette étape."));
    } finally {
      setBusy(false);
    }
  };

  if (!d) return error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p> : <PageLoading />;
  const step = nextDriverStep(d.status);
  const finish = canFinish(d.status);
  const fee = Number(d.cod_amount);

  return (
    <div className="space-y-4">
      <Link href="/livreur" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Mes livraisons
      </Link>

      <section className="rounded-xl border border-black/10 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-lg font-semibold text-gray-900">{d.customer_name}</h1>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[d.status]}`}>
            {STATUS_LABEL[d.status]}
          </span>
        </div>
        <p className="text-sm text-gray-600">Commande n° {d.order_number}, {d.vendor_name}</p>
        {d.address ? (
          <p className="mt-3 text-gray-900">{d.address}{d.quartier ? `, ${d.quartier}` : ''}</p>
        ) : (
          <p className="mt-3 text-sm text-gray-600">{d.quartier || 'Quartier non précisé'} (adresse masquée après le jour de la livraison)</p>
        )}
        {d.customer_phone && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={`tel:${d.customer_phone}`} className={`${secondary} inline-flex items-center justify-center gap-2`}>
              <Phone className="h-4 w-4" aria-hidden /> Appeler
            </a>
            <a href={whatsappLink(d.customer_phone)} target="_blank" rel="noopener noreferrer" className={`${secondary} inline-flex items-center justify-center gap-2`}>
              <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
            </a>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-black/10 bg-white p-4">
        <h2 className="text-sm font-semibold text-gray-600">Articles</h2>
        <ul className="mt-2 space-y-1 text-gray-900">
          {d.items.map((i) => <li key={i.name}>{i.quantity} × {i.name}</li>)}
        </ul>
        {fee > 0 && <p className="mt-3 font-medium text-gray-900">Frais de livraison à encaisser : {formatMoney(fee)}</p>}
      </section>

      {d.status === 'FAILED' && d.failure_reason && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Échec : {d.failure_reason}</p>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {form === 'delivered' && (
        <form className="space-y-3 rounded-xl border border-black/10 bg-white p-4"
          onSubmit={(e) => { e.preventDefault(); send('DELIVERED', { recipient_name: recipient, ...(fee > 0 ? { cod_collected: cashTaken } : {}) }); }}>
          <label className="block text-sm font-medium text-gray-900">
            Nom de la personne qui a reçu le colis (facultatif)
            <input value={recipient} onChange={(e) => setRecipient(e.target.value)} className={field} autoComplete="off" />
          </label>
          {fee > 0 && (
            <label className="flex items-center gap-2 text-gray-900">
              <input type="checkbox" checked={cashTaken} onChange={(e) => setCashTaken(e.target.checked)} className="h-5 w-5" />
              J’ai encaissé {formatMoney(fee)}
            </label>
          )}
          <button type="submit" disabled={busy} className={primary}>Confirmer la livraison</button>
          <button type="button" onClick={() => setForm('none')} className={secondary}>Annuler</button>
        </form>
      )}

      {form === 'failed' && (
        <form className="space-y-3 rounded-xl border border-black/10 bg-white p-4"
          onSubmit={(e) => { e.preventDefault(); send('FAILED', { failure_reason: reason }); }}>
          <label className="block text-sm font-medium text-gray-900">
            Que s’est-il passé ?
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} required rows={3} className={field}
              placeholder="Cliente absente, adresse introuvable…" />
          </label>
          <button type="submit" disabled={busy || !reason.trim()} className={primary}>Signaler l’échec</button>
          <button type="button" onClick={() => setForm('none')} className={secondary}>Annuler</button>
        </form>
      )}

      {form === 'none' && (
        <div className="space-y-2">
          {step && <button type="button" disabled={busy} onClick={() => send(step.status)} className={primary}>{step.label}</button>}
          {finish.delivered && <button type="button" disabled={busy} onClick={() => setForm('delivered')} className={primary}>Colis livré</button>}
          {finish.failed && <button type="button" disabled={busy} onClick={() => setForm('failed')} className={secondary}>Signaler un échec</button>}
        </div>
      )}
    </div>
  );
}
