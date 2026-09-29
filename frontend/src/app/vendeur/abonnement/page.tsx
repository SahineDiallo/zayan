'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Check, CheckCircle2, Clock, Download, Loader2, ShieldAlert, Sparkles, Zap,
} from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { usePlans } from '@/src/hooks/usePlans';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import { Skeleton } from '@/src/components/ui/skeleton';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';

const fmt = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('fr-FR'));
const fmtDate = (s: string | null) =>
  s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';

interface SubHistoryEntry {
  id: string;
  status: string;
  amount: number;
  billing_period: string;
  paid_at: string | null;
  created_at: string;
  is_renewal: boolean;
}

interface SubState {
  plan: string;
  plan_name: string;
  pending_plan: string | null;
  pending_plan_name: string | null;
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
  history: SubHistoryEntry[];
}

const PAYMENT_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  COMPLETED: { label: 'Payé', cls: 'bg-cockpit-success-container text-[#27ae60]' },
  PENDING: { label: 'En attente', cls: 'bg-cockpit-warning-container text-cockpit-warning' },
  FAILED: { label: 'Échoué', cls: 'bg-cockpit-error-container text-cockpit-error' },
  CANCELLED: { label: 'Annulé', cls: 'bg-cockpit-surface-container text-cockpit-on-surface-variant' },
};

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
  const { plans } = usePlans();
  const [upgradingTo, setUpgradingTo] = useState<string | null>(null);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);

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

  const requestUpgrade = async (planCode: string) => {
    setUpgradingTo(planCode);
    setUpgradeError(null);
    try {
      await apiClient.post('/subscription/request-upgrade/', { plan: planCode });
      await load();
    } catch (err) {
      setUpgradeError(extractErrorMessage(err, 'Impossible de programmer ce changement de formule.'));
    } finally {
      setUpgradingTo(null);
    }
  };

  const cancelPendingUpgrade = async () => {
    setUpgradingTo('cancel');
    setUpgradeError(null);
    try {
      await apiClient.post('/subscription/cancel-pending-upgrade/');
      await load();
    } catch (err) {
      setUpgradeError(extractErrorMessage(err, "Impossible d'annuler ce changement de formule."));
    } finally {
      setUpgradingTo(null);
    }
  };

  const s = state;
  const su = s ? STATUS_UI[s.subscription_status] : null;
  const annualAmount = s?.price_year ?? null;
  const amountToPay = billing === 'YEAR' ? annualAmount : s?.price_month ?? null;
  const isActive = s?.subscription_status === 'ACTIVE';
  const cta = isActive ? 'Renouveler maintenant' : 'Activer mon abonnement';

  return (
    <div className="max-w-4xl space-y-6 font-cockpit-body">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-cockpit-on-surface-variant/70 mb-1">
            Gestion <span className="mx-1 text-cockpit-outline-variant">/</span> Abonnement &amp; Formules
          </p>
          <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Mon Abonnement &amp; Facturation</h1>
          <p className="mt-1 text-sm text-cockpit-on-surface-variant">
            Gérez votre offre Zayan, vos options de paiement mobile et vos factures.
          </p>
        </div>
        {s && !loading && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 text-cockpit-on-surface shadow-sm hover:bg-cockpit-surface-container transition-colors text-sm font-semibold"
            >
              <Download className="w-4 h-4" />
              Relevé annuel (PDF)
            </button>
            {s.billing === 'RECURRING' && (
              <button
                type="button"
                onClick={startPayment}
                disabled={paying}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cockpit-primary-container text-white shadow-sm hover:bg-cockpit-primary transition-colors text-sm font-semibold disabled:opacity-60"
              >
                {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                Prolonger la formule
              </button>
            )}
          </div>
        )}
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
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              {su && (
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${su.cls}`}>
                  <su.Icon className="h-3.5 w-3.5" />
                  Abonnement {su.label.toLowerCase()}
                </span>
              )}
              {s.subscription_status === 'TRIALING' && (
                <span className="text-xs font-semibold text-cockpit-on-surface-variant">
                  {s.trial_days_left} jour{s.trial_days_left > 1 ? 's' : ''} restants
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <p className="text-sm text-cockpit-on-surface-variant">Formule {s.plan_name}</p>
                <p className="mt-1 text-3xl font-bold text-cockpit-on-surface">
                  {fmt(s.price_month)} <span className="text-sm font-normal text-cockpit-on-surface-variant">FCFA / mois</span>
                </p>
                {s.price_year && (
                  <p className="text-xs text-cockpit-on-surface-variant mt-0.5">ou {fmt(s.price_year)} FCFA / an</p>
                )}
              </div>
              <div className="bg-cockpit-surface-container rounded-xl p-3.5">
                <p className="text-[10px] font-bold uppercase text-cockpit-on-surface-variant/70">
                  {s.subscription_status === 'TRIALING' ? 'Fin de la période d’essai' : 'Prochaine échéance'}
                </p>
                <p className="text-sm font-bold text-cockpit-on-surface mt-0.5">
                  {fmtDate(s.subscription_status === 'TRIALING' ? s.trial_ends_at : s.paid_until)}
                </p>
                <p className="text-xs text-cockpit-on-surface-variant mt-1">
                  Accès actif jusqu&apos;à cette date. Vos catalogues et caisses restent opérationnels sans interruption.
                </p>
              </div>
            </div>

            {s.pending_plan_name && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cockpit-primary-fixed/30 px-4 py-3">
                <p className="text-sm text-cockpit-on-surface">
                  <Sparkles className="inline h-4 w-4 mb-0.5 mr-1 text-cockpit-primary-container" />
                  Passage à <strong>{s.pending_plan_name}</strong> programmé pour votre prochain renouvellement
                  {s.paid_until ? ` (${fmtDate(s.paid_until)})` : ''}.
                </p>
                <button
                  type="button"
                  onClick={cancelPendingUpgrade}
                  disabled={upgradingTo === 'cancel'}
                  className="text-xs font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface underline disabled:opacity-50"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>

          {plans.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-cockpit-on-surface mb-3">Nos formules Zayan Business</p>
              {upgradeError && <p className="mb-3 text-sm text-cockpit-error">{upgradeError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {plans.filter((p) => p.billing === 'RECURRING').map((p) => {
                  const isCurrent = p.code === s.plan;
                  const isPending = p.code === s.pending_plan;
                  const rank: Record<string, number> = { LINGUERE: 1, DALINCOR: 2, WURUS: 3 };
                  const isUpgrade = rank[p.code] > rank[s.plan];
                  return (
                    <div
                      key={p.code}
                      className={`rounded-2xl border p-5 flex flex-col justify-between ${
                        isCurrent ? 'border-cockpit-primary-container ring-1 ring-cockpit-primary-container' : 'border-cockpit-outline-variant/30'
                      } bg-cockpit-surface-lowest`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <h3 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">{p.name}</h3>
                          {isCurrent && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-cockpit-primary-container text-white">
                              Formule en cours
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-cockpit-on-surface-variant mb-3">{p.tagline}</p>
                        <p className="text-2xl font-bold text-cockpit-on-surface mb-3">
                          {fmt(p.price_month)} <span className="text-sm font-normal text-cockpit-on-surface-variant">FCFA/mois</span>
                        </p>
                        <ul className="space-y-1.5 mb-4">
                          {p.highlights.slice(0, 4).map((h) => (
                            <li key={h} className="flex items-start gap-2 text-xs text-cockpit-on-surface">
                              <Check className="h-3.5 w-3.5 text-cockpit-primary-container shrink-0 mt-0.5" />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      {isCurrent ? (
                        <button type="button" disabled className="w-full py-2.5 rounded-xl text-sm font-semibold bg-cockpit-surface-container text-cockpit-on-surface-variant cursor-default">
                          Formule en cours
                        </button>
                      ) : isPending ? (
                        <button type="button" disabled className="w-full py-2.5 rounded-xl text-sm font-semibold bg-cockpit-primary-fixed/40 text-cockpit-primary-container cursor-default">
                          Programmé
                        </button>
                      ) : isUpgrade ? (
                        <button
                          type="button"
                          onClick={() => requestUpgrade(p.code)}
                          disabled={upgradingTo !== null || Boolean(s.pending_plan)}
                          className="w-full py-2.5 rounded-xl text-sm font-semibold bg-cockpit-primary-container text-white hover:bg-cockpit-primary transition-colors disabled:opacity-50"
                        >
                          {upgradingTo === p.code ? 'Programmation...' : `Passer à ${p.name}`}
                        </button>
                      ) : (
                        <p className="text-xs text-center text-cockpit-on-surface-variant py-2.5">
                          Contactez le support pour rétrograder
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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

          {s.history.length > 0 && (
            <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest overflow-hidden">
              <div className="px-5 py-4 border-b border-cockpit-outline-variant/20">
                <p className="text-sm font-semibold text-cockpit-on-surface">Historique des paiements</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[480px]">
                  <thead>
                    <tr className="bg-cockpit-surface-low text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                      <th className="px-5 py-2.5">Date</th>
                      <th className="px-5 py-2.5">Période</th>
                      <th className="px-5 py-2.5 text-right">Montant</th>
                      <th className="px-5 py-2.5 text-right">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cockpit-outline-variant/20">
                    {s.history.map((h) => {
                      const statusUi = PAYMENT_STATUS_LABELS[h.status] ?? PAYMENT_STATUS_LABELS.PENDING;
                      return (
                        <tr key={h.id}>
                          <td className="px-5 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                            {fmtDate(h.paid_at ?? h.created_at)}
                          </td>
                          <td className="px-5 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                            {h.billing_period === 'YEAR' ? 'Annuel' : 'Mensuel'}{h.is_renewal ? ' · renouvellement' : ''}
                          </td>
                          <td className="px-5 py-3 text-right font-semibold text-cockpit-on-surface whitespace-nowrap">
                            {fmt(h.amount)} FCFA
                          </td>
                          <td className="px-5 py-3 text-right">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${statusUi.cls}`}>
                              {statusUi.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default VendeurAbonnementPage;
