'use client';

import { useState } from 'react';
import { useAdminVendors, toggleVendorActive } from '@/src/hooks/useAdminAnalytics';
import { extractErrorMessage } from '@/src/lib/errors';
import { Skeleton } from '@/src/components/ui/skeleton';
import { shopUrl } from '@/src/lib/shopUrl';

const D = (s: string | null) =>
  s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' }) : '—';

const STATUS_CLS: Record<string, string> = {
  APPROVED: 'text-[#1baf7a]',
  PENDING: 'text-amber-600',
  REJECTED: 'text-discount',
  SUSPENDED: 'text-discount',
};

const SUB_STATUS_CLS: Record<string, string> = {
  ACTIVE: 'text-[#1baf7a]',
  TRIALING: 'text-amber-600',
  PAST_DUE: 'text-discount',
  CANCELED: 'text-body',
};

const PLAN_OPTIONS = ['DIANKH_BI', 'LINGUERE', 'DALINCOR', 'WURUS'];
const STATUS_OPTIONS = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];
const PAGE = 50;
const th = 'px-3 py-2 text-left text-xs font-semibold text-body whitespace-nowrap';
const td = 'px-3 py-2.5 text-sm text-foreground whitespace-nowrap';

const AdminVendeursPage = () => {
  const [plan, setPlan] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, mutate } = useAdminVendors({ plan, status, search, limit: PAGE, offset });
  const rows = data?.results ?? [];
  const total = data?.total ?? 0;

  const handleToggle = async (vendorId: string) => {
    setError(null);
    setTogglingId(vendorId);
    try {
      await toggleVendorActive(vendorId);
      await mutate();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible de modifier cette boutique."));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-foreground">Vendeurs</h1>
        <p className="mt-1 text-sm text-body">{total} boutique{total > 1 ? 's' : ''}.</p>
      </div>

      {error && (
        <p className="text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setOffset(0); }}
          placeholder="Nom de la boutique..."
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm w-64"
        />
        <select value={plan} onChange={(e) => { setPlan(e.target.value); setOffset(0); }}
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm">
          <option value="">Toutes offres</option>
          {PLAN_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }}
          className="rounded-md border border-[#e0e0e0] px-3 py-1.5 text-sm">
          <option value="">Tous statuts</option>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#eee] bg-white">
        {isLoading ? (
          <div className="p-4 space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8" />)}</div>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-body">Aucun vendeur.</p>
        ) : (
          <table className="w-full">
            <thead><tr className="border-b border-[#f0f0f0]">
              <th className={th}>Boutique</th><th className={th}>Offre</th><th className={th}>Statut</th>
              <th className={th}>Abonnement</th><th className={th}>Boutique active</th>
              <th className={th}>Inscrit le</th><th className={`${th} text-right`}>Action</th>
            </tr></thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} className="border-b border-[#f5f5f5] last:border-0">
                  <td className={td}>
                    <a href={shopUrl(v.slug)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                      {v.name}
                    </a>
                  </td>
                  <td className={td}>{v.plan_name}</td>
                  <td className={`${td} font-medium ${STATUS_CLS[v.status] ?? ''}`}>{v.status}</td>
                  <td className={`${td} font-medium ${SUB_STATUS_CLS[v.subscription_status] ?? ''}`}>{v.subscription_status}</td>
                  <td className={td}>
                    <span className={`text-xs font-semibold px-2 py-1 rounded ${
                      v.is_active ? 'bg-[#e6f7e6] text-[#2a7a25]' : 'bg-[#f0f0f0] text-body'
                    }`}>
                      {v.is_active ? 'Active' : 'Désactivée'}
                    </span>
                  </td>
                  <td className={`${td} text-xs text-body`}>{D(v.created_at)}</td>
                  <td className={`${td} text-right`}>
                    <button
                      type="button"
                      onClick={() => handleToggle(v.id)}
                      disabled={togglingId === v.id}
                      className="text-sm font-semibold text-primary hover:underline disabled:opacity-50"
                    >
                      {v.is_active ? 'Désactiver' : 'Activer'}
                    </button>
                  </td>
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

export default AdminVendeursPage;
