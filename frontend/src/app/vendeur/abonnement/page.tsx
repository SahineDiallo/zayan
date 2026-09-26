'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, Loader2, ShieldAlert } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import { Skeleton } from '@/src/components/ui/skeleton';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('fr-FR'));
const fmtDate = (s: string | null) =>
  s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';

interface SubState {
  plan: string;
  plan_name: string;
  billing: 'ONCE' | 'RECURRING';
  billing_period: 'MONTH' | 'YEAR';
  subscription_status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED';
  trial_ends_at: string | null;
  trial_days_left: number;
  paid_until: string | null;
  access_until: string | null;
  renewal_due: boolean;
  in_grace: boolean;
  grace_ends_at: string | null;
  price_month: number;
  price_year: number | null;
  price_once: number | null;
  commission: null | {
    rate: number;
    owed: number;
    inscription_paid: boolean;
    inscription_paid_at: string | null;
    inscription_price: number | null;
    last_payment: null | {
      id: string;
      status: string;
      amount: number;
      wave_launch_url: string;
      created_at: string;
    };
  };
  last_payment: null | {
    id: string;
    status: string;
    amount: number;
    billing_period: string;
    wave_launch_url: string;
    created_at: string;
  };
}

const STATUS_UI: Record<SubState['subscription_status'], { label: string; cls: string; Icon: typeof Clock }> = {
  TRIALING: { label: 'Période d’essai', cls: 'bg-cockpit-warning-container text-cockpit-warning', Icon: Clock },
  ACTIVE: { label: 'Actif', cls: 'bg-cockpit-success-container text-[#27ae60]', Icon: CheckCircle2 },
  PAST_DUE: { label: 'Expiré', cls: 'bg-cockpit-error-container text-cockpit-error', Icon: ShieldAlert },
  CANCELED: { label: 'Annulé', cls: 'bg-cockpit-surface-container text-cockpit-on-surface-variant', Icon: ShieldAlert },
};

const VendeurAbonnementPage = () => {
  const { vendor, refresh: refreshVendor } = useVendor();
  const params = useSearchParams();
  const justReturned = params.get('pd'); // 'ok' | 'err' | null
  const justComm = params.get('comm'); // 'ok' | 'err' | null

  const [state, setState] = useState<SubState | null>(null);
  const [loading, setLoading] = useState(true);
  const [billing, setBilling] = useState<'MONTH' | 'YEAR'>('MONTH');
  const [paying, setPaying] = useState(false);
  const [commPaying, setCommPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(justReturned === 'ok' || justComm === 'ok');

  const load = useCallback(async () => {
    try {
      const s = await apiClient.get<SubState>('/subscription/');
      setState(s);
      setBilling(s.billing_period === 'YEAR' && s.price_year ? 'YEAR' : 'MONTH');
    } catch {
      /* handled by !state */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // On return from Wave, reconcile the pending payment then refresh.
  useEffect(() => {
    if (justReturned !== 'ok') return;
    const pid =
      typeof window !== 'undefined' ? window.sessionStorage.getItem('zayan_sub_payment_id') : null;
    let tries = 0;
    const tick = async () => {
      tries += 1;
      try {
        if (pid) await apiClient.get(`/subscription/reconcile/${pid}/`);
      } catch { /* keep polling */ }
      await load();
      await refreshVendor();
      const s = await apiClient.get<SubState>('/subscription/').catch(() => null);
      if (s?.subscription_status === 'ACTIVE' || tries >= 5) {
        setReconciling(false);
        window.sessionStorage.removeItem('zayan_sub_payment_id');
      } else {
        setTimeout(tick, 3000);
      }
    };
    tick();
  }, [justReturned, load, refreshVendor]);

  // On return from a Wave commission payment, reconcile then refresh.
  useEffect(() => {
    if (justComm !== 'ok') return;
    const pid =
      typeof window !== 'undefined' ? window.sessionStorage.getItem('zayan_comm_payment_id') : null;
    let tries = 0;
    const tick = async () => {
      tries += 1;
      try {
        if (pid) await apiClient.get(`/commission/reconcile/${pid}/`);
      } catch { /* keep polling */ }
      const s = await apiClient.get<SubState>('/subscription/').catch(() => null);
      if (s) setState(s);
      if ((s && s.commission?.owed === 0) || tries >= 5) {
        setReconciling(false);
        window.sessionStorage.removeItem('zayan_comm_payment_id');
      } else {
        setTimeout(tick, 3000);
      }
    };
    tick();
  }, [justComm]);

  if (!vendor) return null;
  if (!vendor.my_permissions?.is_owner) return <NoSectionAccess />;

  const startPayment = async () => {
    setPaying(true);
    setError(null);
    try {
      const { wave_launch_url, payment_id } = await apiClient.post<{ wave_launch_url: string; payment_id: string }>(
        '/subscription/pay/',
        { billing_period: billing },
      );
      window.sessionStorage.setItem('zayan_sub_payment_id', payment_id);
      window.location.href = wave_launch_url;
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de démarrer le paiement. Réessayez.'));
      setPaying(false);
    }
  };

  const startCommissionPayment = async () => {
    setCommPaying(true);
    setError(null);
    try {
      const { wave_launch_url, payment_id } = await apiClient.post<{ wave_launch_url: string; payment_id: string }>(
        '/commission/pay/',
        {},
      );
      window.sessionStorage.setItem('zayan_comm_payment_id', payment_id);
      window.location.href = wave_launch_url;
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de démarrer le paiement. Réessayez.'));
      setCommPaying(false);
    }
  };

  const s = state;
  const su = s ? STATUS_UI[s.subscription_status] : null;
  const annualAmount = s?.price_year ?? null;
  const amountToPay = billing === 'YEAR' ? annualAmount : s?.price_month ?? null;
  const isActive = s?.subscription_status === 'ACTIVE';
  const cta = isActive ? 'Renouveler maintenant' : 'Activer mon abonnement';

  return (
    <div className="max-w-2xl space-y-6 font-cockpit-body">
      <div>
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Abonnement & Facturation</h1>
        <p className="mt-1 text-sm text-cockpit-on-surface-variant">Votre offre Zayan et son renouvellement.</p>
      </div>

      {reconciling && (
        <div className="flex items-center gap-3 rounded-lg bg-cockpit-warning-container px-4 py-3 text-sm text-cockpit-warning">
          <Loader2 className="h-4 w-4 animate-spin" />
          Confirmation de votre paiement en cours…
        </div>
      )}
      {justReturned === 'err' && !reconciling && (
        <div className="rounded-lg bg-cockpit-error-container px-4 py-3 text-sm text-cockpit-error">
          Le paiement n’a pas abouti. Vous pouvez réessayer ci-dessous.
        </div>
      )}

      {loading || !s ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : s.billing === 'ONCE' ? (
        <>
          <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-cockpit-on-surface-variant">Offre actuelle</p>
                <p className="text-lg font-bold text-cockpit-on-surface">{s.plan_name}</p>
              </div>
              {su && (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${su.cls}`}>
                  <su.Icon className="h-3.5 w-3.5" />
                  {su.label}
                </span>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-cockpit-on-surface-variant">Inscription</p>
                <p className="font-medium text-cockpit-on-surface">
                  {s.commission?.inscription_paid
                    ? `Réglée le ${fmtDate(s.commission.inscription_paid_at)}`
                    : `${fmt(s.commission?.inscription_price ?? s.price_once)} FCFA — à régler`}
                </p>
              </div>
              <div>
                <p className="text-cockpit-on-surface-variant">Commission Zayan</p>
                <p className="font-medium text-cockpit-on-surface">{s.commission?.rate ?? 6}% par vente enregistrée</p>
              </div>
            </div>
            <p className="mt-4 text-xs text-cockpit-on-surface-variant">
              Inscription unique, sans abonnement. Zayan prélève {s.commission?.rate ?? 6}% sur chaque vente&nbsp;: pour les
              commandes en ligne et paiements à la livraison, la commission est retenue automatiquement au règlement. Pour
              les ventes en caisse, elle s’accumule ici et se règle par Wave.
            </p>
          </div>

          {!s.commission?.inscription_paid && (
            <div className="rounded-2xl border border-cockpit-primary-container/30 bg-cockpit-primary-fixed/20 p-5">
              <p className="text-sm font-semibold text-cockpit-on-surface">Activer ma boutique</p>
              <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                Réglez l’inscription unique de {fmt(s.commission?.inscription_price ?? s.price_once)} FCFA pour rendre votre
                boutique visible.
              </p>
              {error && <p className="mt-3 text-sm text-cockpit-error">{error}</p>}
              <button
                type="button"
                onClick={startPayment}
                disabled={paying}
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
              >
                {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                Payer l’inscription
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
            <p className="text-sm font-semibold text-cockpit-on-surface">Commission à régler</p>
            <div className="mt-3 flex items-end gap-1.5">
              <span className="text-3xl font-bold text-cockpit-on-surface">{fmt(s.commission?.owed ?? 0)}</span>
              <span className="pb-1 text-sm text-cockpit-on-surface-variant">FCFA</span>
            </div>
            <p className="mt-1 text-xs text-cockpit-on-surface-variant">
              Total des commissions sur vos ventes en caisse non encore réglées. Les commandes en ligne et à la livraison
              sont déjà déduites automatiquement.
            </p>
            {error && !paying && <p className="mt-3 text-sm text-cockpit-error">{error}</p>}
            <button
              type="button"
              onClick={startCommissionPayment}
              disabled={commPaying || !s.commission || s.commission.owed <= 0}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
            >
              {commPaying && <Loader2 className="h-4 w-4 animate-spin" />}
              Régler la commission par Wave
            </button>
          </div>

          {s.commission?.last_payment && (
            <p className="text-xs text-cockpit-on-surface-variant">
              Dernier règlement de commission : {fmt(s.commission.last_payment.amount)} FCFA ·{' '}
              {s.commission.last_payment.status} · {fmtDate(s.commission.last_payment.created_at)}
            </p>
          )}
        </>
      ) : (
        <>
          {s.renewal_due && (
            <div className="rounded-2xl border border-cockpit-error/30 bg-cockpit-error-container/60 p-5">
              <p className="text-sm font-semibold text-cockpit-error">
                {s.in_grace
                  ? `Votre abonnement a expiré. Votre boutique reste visible jusqu’au ${fmtDate(s.grace_ends_at)} — renouvelez maintenant pour éviter toute interruption.`
                  : 'Votre abonnement a expiré et votre boutique est masquée. Renouvelez pour la réactiver immédiatement.'}
              </p>
              <button
                type="button"
                onClick={startPayment}
                disabled={paying}
                className="mt-3 inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-5 py-2.5 text-sm font-semibold text-white hover:bg-cockpit-primary disabled:opacity-60"
              >
                {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                Renouveler en 1 clic
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-cockpit-on-surface-variant">Offre actuelle</p>
                <p className="text-lg font-bold text-cockpit-on-surface">{s.plan_name}</p>
              </div>
              {su && (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${su.cls}`}>
                  <su.Icon className="h-3.5 w-3.5" />
                  {su.label}
                </span>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
              {s.subscription_status === 'TRIALING' ? (
                <div>
                  <p className="text-cockpit-on-surface-variant">Essai jusqu’au</p>
                  <p className="font-medium text-cockpit-on-surface">
                    {fmtDate(s.trial_ends_at)} · {s.trial_days_left} j restants
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-cockpit-on-surface-variant">Accès payé jusqu’au</p>
                  <p className="font-medium text-cockpit-on-surface">{fmtDate(s.paid_until)}</p>
                </div>
              )}
              <div>
                <p className="text-cockpit-on-surface-variant">Tarif</p>
                <p className="font-medium text-cockpit-on-surface">
                  {fmt(s.price_month)} F/mois{s.price_year ? ` · ${fmt(s.price_year)} F/an` : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
            <p className="text-sm font-semibold text-cockpit-on-surface">Payer mon abonnement</p>

            {annualAmount && (
              <div className="mt-3 inline-flex rounded-full border border-cockpit-outline-variant/40 p-1 text-sm font-semibold">
                {(['MONTH', 'YEAR'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBilling(b)}
                    className={`rounded-full px-4 py-1.5 transition-colors ${
                      billing === b ? 'bg-cockpit-primary-container text-white' : 'text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
                    }`}
                  >
                    {b === 'MONTH' ? 'Mensuel' : 'Annuel'}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-4 flex items-end gap-1.5">
              <span className="text-3xl font-bold text-cockpit-on-surface">{fmt(amountToPay)}</span>
              <span className="pb-1 text-sm text-cockpit-on-surface-variant">FCFA {billing === 'YEAR' ? '/an' : '/mois'}</span>
            </div>
            <p className="mt-1 text-xs text-cockpit-on-surface-variant">
              Paiement par Wave. Vous serez redirigé, puis votre accès sera prolongé automatiquement.
            </p>

            {error && <p className="mt-3 text-sm text-cockpit-error">{error}</p>}

            <button
              type="button"
              onClick={startPayment}
              disabled={paying || !amountToPay}
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
            >
              {paying && <Loader2 className="h-4 w-4 animate-spin" />}
              {cta}
            </button>
          </div>

          {s.last_payment && (
            <p className="text-xs text-cockpit-on-surface-variant">
              Dernier paiement : {fmt(s.last_payment.amount)} FCFA · {s.last_payment.status} ·{' '}
              {fmtDate(s.last_payment.created_at)}
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default VendeurAbonnementPage;
