'use client';

import { useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import {
  useClaims, resolveClaim, type Claim, type ClaimSettlement,
} from '@/src/hooks/useClaims';
import { Skeleton } from '@/src/components/ui/skeleton';
import { extractErrorMessage } from '@/src/lib/errors';

const F = (n: string | number) => Math.round(Number(n)).toLocaleString('fr-FR');
const D = (s: string | null) => (s ? new Date(s).toLocaleString('fr-FR') : '—');

function ResolvePanel({ claim, onDone }: { claim: Claim; onDone: () => void }) {
  const paidSettlements = claim.settlements.filter((s) => s.status === 'PAID');
  const [note, setNote] = useState('');
  const [reverse, setReverse] = useState<string[]>(paidSettlements.map((s) => s.pkId));
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const act = async (resolution: 'refund' | 'reject' | 'replace') => {
    setBusy(resolution); setErr(null);
    try {
      await resolveClaim(claim.pkId, {
        resolution, note,
        reverse_settlement_ids: resolution === 'refund' ? reverse : [],
      });
      onDone();
    } catch (e) {
      setErr(extractErrorMessage(e, 'Résolution impossible.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3 border-t border-[#f0f0f0] px-4 py-4">
      {paidSettlements.length > 0 && (
        <div className="rounded-lg bg-amber-50 p-3">
          <p className="mb-1.5 text-xs font-semibold text-amber-800">
            Le vendeur a déjà été réglé. Cochez les versements à reprendre avant de rembourser.
          </p>
          {paidSettlements.map((s: ClaimSettlement) => (
            <label key={s.pkId} className="flex items-center gap-2 text-xs text-amber-900">
              <input
                type="checkbox"
                checked={reverse.includes(s.pkId)}
                onChange={(e) =>
                  setReverse((r) => (e.target.checked ? [...r, s.pkId] : r.filter((x) => x !== s.pkId)))
                }
                className="h-4 w-4 accent-black"
              />
              {s.vendor_name} — {F(s.net_amount)} FCFA (payout {s.wave_payout_id || '—'})
            </label>
          ))}
        </div>
      )}

      <textarea
        value={note} onChange={(e) => setNote(e.target.value)} rows={2}
        placeholder="Note de résolution (visible en interne)"
        className="w-full resize-none rounded-md border border-[#e0e0e0] px-3 py-2 text-sm outline-none focus:border-rose-brand"
      />
      {err && <p className="text-xs text-discount">{err}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          type="button" onClick={() => act('refund')} disabled={busy !== null}
          className="inline-flex items-center gap-1.5 rounded-full bg-rose-brand px-4 py-2 text-xs font-semibold text-white hover:bg-rose-brand-dark disabled:opacity-60"
        >
          {busy === 'refund' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Rembourser l’acheteur
        </button>
        <button
          type="button" onClick={() => act('replace')} disabled={busy !== null}
          className="rounded-full border border-[#e0e0e0] px-4 py-2 text-xs font-semibold text-body hover:bg-[#f8f8f8] disabled:opacity-60"
        >
          Renvoi convenu
        </button>
        <button
          type="button" onClick={() => act('reject')} disabled={busy !== null}
          className="rounded-full border border-[#e0e0e0] px-4 py-2 text-xs font-semibold text-body hover:bg-[#f8f8f8] disabled:opacity-60"
        >
          Rejeter le litige
        </button>
      </div>
    </div>
  );
}

function ClaimCard({ claim, onChanged }: { claim: Claim; onChanged: () => void }) {
  const o = claim.order;
  const open = claim.status === 'OPEN';
  return (
    <div className="rounded-2xl border border-[#eee] bg-white">
      <div className="flex items-start gap-3 px-4 py-3">
        <span className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-full ${open ? 'bg-discount/10 text-discount' : 'bg-[#f0f0f0] text-body'}`}>
          <ShieldAlert className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">
            {o.order_number} · {o.customer_name} · {F(o.subtotal)} FCFA
          </p>
          <p className="text-xs text-body">
            {claim.role_display} · {claim.reason_display} · {D(claim.created_at)}
          </p>
          {claim.detail && <p className="mt-1 text-sm text-foreground">{claim.detail}</p>}
          {claim.contact_phone && (
            <a href={`tel:${claim.contact_phone}`} className="text-xs text-rose-brand hover:underline">
              {claim.contact_phone}
            </a>
          )}
          {claim.refunds.length > 0 && (
            <p className="mt-1 text-xs text-body">
              Remboursement : {claim.refunds.map((r) => `${F(r.amount)} (${r.status})`).join(', ')}
            </p>
          )}
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${open ? 'bg-discount/10 text-discount' : 'bg-[#1baf7a]/10 text-[#1baf7a]'}`}>
          {claim.status_display}
        </span>
      </div>
      {open ? (
        <ResolvePanel claim={claim} onDone={onChanged} />
      ) : (
        claim.resolution_note && (
          <p className="border-t border-[#f0f0f0] px-4 py-3 text-xs text-body">
            Résolu {D(claim.resolved_at)} — {claim.resolution_note}
          </p>
        )
      )}
    </div>
  );
}

const LitigesPage = () => {
  const [tab, setTab] = useState<'open' | 'all'>('open');
  const { claims, isLoading, refresh } = useClaims(tab);
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-foreground">Litiges</h2>
        <p className="text-sm text-body">Réclamations ouvertes par les acheteurs ou les vendeurs.</p>
      </div>
      <div className="flex gap-2">
        {(['open', 'all'] as const).map((t) => (
          <button
            key={t} type="button" onClick={() => setTab(t)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tab === t ? 'bg-rose-brand text-white' : 'bg-[#f4f4f4] text-body'}`}
          >
            {t === 'open' ? 'Ouverts' : 'Tous'}
          </button>
        ))}
      </div>
      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : claims.length === 0 ? (
        <p className="rounded-2xl border border-[#eee] bg-white py-12 text-center text-sm text-body">
          Aucun litige {tab === 'open' ? 'ouvert' : ''}.
        </p>
      ) : (
        <div className="space-y-2.5">
          {claims.map((c) => <ClaimCard key={c.pkId} claim={c} onChanged={refresh} />)}
        </div>
      )}
    </div>
  );
};

export default LitigesPage;
