'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Check, CheckCircle2, Clock, Download, Loader2, ShieldAlert, Sparkles, Zap,
} from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { usePlans } from '@/src/hooks/usePlans';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import PlanUsageGauges from '@/src/components/vendeur/PlanUsageGauges';
import { Skeleton } from '@/src/components/ui/skeleton';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { breakEvenFcfa, planPriceLabel } from '@/src/lib/offers';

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
  kind?: 'PERIOD' | 'UPGRADE';
}

/** Aperçu d'une descente (GET /subscription/preview/?plan=). */
interface DowngradePreview {
  plan: string;
  plan_name: string;
  items: { key: string; label: string; used: number | null; limit: number | null; effect: string }[];
}

// Rang dans la grille, pour savoir si une offre est au-dessus ou en dessous.
const PLAN_RANK: Record<string, number> = { DIANKH_BI: 0, LINGUERE: 1, DALINCOR: 2, WURUS: 3 };

interface SubState {
  plan: string;
  plan_name: string;
  pending_plan: string | null;
  pending_plan_name: string | null;
  billing: 'FREE' | 'RECURRING';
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
  commission: null | {
    rate: number;
    owed: number;
    /** Commission retenue ce mois-ci sur les ventes en ligne. */
    month_total: number;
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
  /** Montée immédiate : montant au prorata par offre supérieure ({} si impossible). */
  upgrade_quotes: Record<string, { amount: number; days_left: number }>;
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
  // Offre demandée par le message de montée (« Choisir {offre} »).
  const wanted = params.get('offre');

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
  // Panneau ouvert sous les offres : montée au prorata ou descente avec aperçu.
  const [panel, setPanel] = useState<{ kind: 'upgrade' | 'downgrade'; code: string } | null>(null);
  const [preview, setPreview] = useState<DowngradePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const wantedHandled = useRef(false);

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

  // L'usage (jauges) bouge plus souvent que le reste : relu à l'ouverture.
  useEffect(() => { load(); refreshVendor(); }, [load, refreshVendor]);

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

  const startUpgrade = async (planCode: string) => {
    setPaying(true);
    setError(null);
    try {
      const { wave_launch_url, payment_id } = await apiClient.post<{ wave_launch_url: string; payment_id: string }>(
        '/subscription/upgrade/',
        { plan: planCode },
      );
      window.sessionStorage.setItem('zayan_sub_payment_id', payment_id);
      window.location.href = wave_launch_url;
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de démarrer le paiement. Réessayez.'));
      setPaying(false);
    }
  };

  const openPanel = useCallback(async (kind: 'upgrade' | 'downgrade', code: string) => {
    setPanel({ kind, code });
    setError(null);
    setPreview(null);
    setPreviewError(null);
    window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
    if (kind === 'downgrade') {
      try {
        setPreview(await apiClient.get<DowngradePreview>(`/subscription/preview/?plan=${code}`));
      } catch (err) {
        setPreviewError(extractErrorMessage(err, "Impossible d'afficher l'aperçu. Réessayez."));
      }
    }
  }, []);

  const confirmDowngrade = async (planCode: string) => {
    await requestUpgrade(planCode);
    setPanel(null);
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

  // ?offre=CODE : la carte est mise en avant et son panneau s'ouvre, une fois.
  useEffect(() => {
    if (wantedHandled.current || !state || plans.length === 0 || !wanted) return;
    wantedHandled.current = true;
    const target = plans.find((p) => p.code === wanted);
    if (!target || target.code === state.plan || target.billing === 'FREE') return;
    if (state.upgrade_quotes?.[target.code]) void openPanel('upgrade', target.code);
    else if (state.billing === 'RECURRING' && state.subscription_status === 'ACTIVE'
      && PLAN_RANK[target.code] < PLAN_RANK[state.plan]) void openPanel('downgrade', target.code);
    else if (state.pending_plan !== target.code) void requestUpgrade(target.code);
    // requestUpgrade est recréée à chaque rendu ; l'effet ne doit tourner qu'une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, plans, wanted, openPanel]);

  if (!vendor) return null;
  if (!vendor.my_permissions?.is_owner) return <NoSectionAccess />;

  const s = state;
  const su = s ? STATUS_UI[s.subscription_status] : null;
  const isTrial = s?.subscription_status === 'TRIALING';
  const isFree = s?.billing === 'FREE';
  // Pendant l'essai et sur Jànq-bi, la boutique choisit librement son offre payante.
  const choosing = isTrial || isFree;
  const freePlan = plans.find((p) => p.billing === 'FREE');
  const entryPlan = plans.find((p) => p.code === 'LINGUERE');
  const breakEven = breakEvenFcfa(plans);
  // Le paiement achète l'offre choisie, sinon l'offre actuelle.
  const chargePlan = s ? plans.find((p) => p.code === (s.pending_plan ?? s.plan)) : undefined;
  const annualAmount = chargePlan?.price_year ?? null;
  const amountToPay = billing === 'YEAR' ? annualAmount : chargePlan?.price_month ?? null;
  const isPaidActive = s?.subscription_status === 'ACTIVE' && s.billing === 'RECURRING';
  const showPayment = Boolean(s && (s.billing === 'RECURRING' || s.pending_plan));
  const payTitle = isPaidActive && !s?.pending_plan ? 'Renouveler mon abonnement' : `Payer ${chargePlan?.name ?? s?.plan_name ?? ''}`;
  const cta = isPaidActive && !s?.pending_plan ? 'Renouveler maintenant' : 'Payer avec Wave';
  const freeName = freePlan?.name ?? 'Jànq-bi';
  const daysLeft = s?.trial_days_left ?? 0;
  const periodLabel = s?.billing_period === 'YEAR' ? 'an' : 'mois';
  const priceFor = (code: string) => {
    const plan = plans.find((p) => p.code === code);
    return s?.billing_period === 'YEAR' && plan?.price_year ? plan.price_year : plan?.price_month ?? null;
  };
  const panelPlan = panel ? plans.find((p) => p.code === panel.code) : undefined;
  const panelQuote = panel && s ? s.upgrade_quotes?.[panel.code] : undefined;

  return (
    <div className="max-w-5xl space-y-6 font-cockpit-body">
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
            {isPaidActive && (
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
      ) : (
        <>
          {isTrial && (
            <div className="rounded-2xl border border-cockpit-warning/30 bg-cockpit-warning-container/60 p-5">
              <p className="text-sm font-semibold text-cockpit-on-surface">
                <Clock className="inline h-4 w-4 mb-0.5 mr-1.5 text-cockpit-warning" />
                Essai {s.plan_name} : {daysLeft} jour{daysLeft > 1 ? 's' : ''} restant{daysLeft > 1 ? 's' : ''}
              </p>
              <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                Votre essai se termine le {fmtDate(s.trial_ends_at)}. Choisissez une offre et payez-la avant cette
                date&nbsp;: la période payée commence à la fin de l’essai, vous ne perdez aucun jour. Sans choix, votre
                boutique passe sur {freeName}, gratuite, et reste en ligne.
              </p>
            </div>
          )}

          {isFree ? (
            <>
              <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-cockpit-on-surface-variant">Offre actuelle</p>
                    <p className="text-lg font-bold text-cockpit-on-surface">{s.plan_name}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-cockpit-success-container text-[#27ae60]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Gratuite
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-cockpit-on-surface-variant">Commission du mois</p>
                    <p className="text-2xl font-bold text-cockpit-on-surface">
                      {fmt(s.commission?.month_total ?? 0)} <span className="text-sm font-normal text-cockpit-on-surface-variant">FCFA</span>
                    </p>
                  </div>
                  <div>
                    <p className="text-cockpit-on-surface-variant">Commission Zayan</p>
                    <p className="font-medium text-cockpit-on-surface">
                      {s.commission?.rate ?? freePlan?.commission_rate} % des ventes en ligne
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-xs text-cockpit-on-surface-variant">
                  {freeName} ne coûte rien chaque mois&nbsp;: Zayan retient sa commission sur vos ventes en ligne au
                  moment du reversement Wave.
                </p>
                {breakEven != null && entryPlan && (
                  <p className="mt-3 rounded-lg bg-cockpit-primary-fixed/30 px-3 py-2 text-xs font-medium text-cockpit-on-surface">
                    Au-delà de {fmt(breakEven)} FCFA de ventes en ligne par mois, {entryPlan.name} vous coûte moins cher
                    que la commission.
                  </p>
                )}
              </div>

              {(s.commission?.owed ?? 0) > 0 && (
                <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
                  <p className="text-sm font-semibold text-cockpit-on-surface">Commission à régler</p>
                  <div className="mt-3 flex items-end gap-1.5">
                    <span className="text-3xl font-bold text-cockpit-on-surface">{fmt(s.commission?.owed ?? 0)}</span>
                    <span className="pb-1 text-sm text-cockpit-on-surface-variant">FCFA</span>
                  </div>
                  <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                    Commissions non encore réglées sur les ventes que Zayan n’a pas encaissées pour vous. Les commandes
                    payées par Wave sont déjà déduites automatiquement.
                  </p>
                  {error && !paying && <p className="mt-3 text-sm text-cockpit-error">{error}</p>}
                  <button
                    type="button"
                    onClick={startCommissionPayment}
                    disabled={commPaying}
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
                  >
                    {commPaying && <Loader2 className="h-4 w-4 animate-spin" />}
                    Régler la commission par Wave
                  </button>
                </div>
              )}

              {s.commission?.last_payment && (
                <p className="text-xs text-cockpit-on-surface-variant">
                  Dernier règlement de commission : {fmt(s.commission.last_payment.amount)} FCFA ·{' '}
                  {s.commission.last_payment.status} · {fmtDate(s.commission.last_payment.created_at)}
                </p>
              )}
            </>
          ) : (
            <>
              {s.renewal_due && !isTrial && (
                <div className="rounded-2xl border border-cockpit-error/30 bg-cockpit-error-container/60 p-5">
                  <p className="text-sm font-semibold text-cockpit-error">
                    {s.in_grace
                      ? `Votre abonnement a expiré. Renouvelez avant le ${fmtDate(s.grace_ends_at)} pour garder ${s.plan_name}. Ensuite, votre boutique passe sur ${freeName} et reste en ligne.`
                      : `Votre abonnement a expiré. Renouvelez pour garder ${s.plan_name}.`}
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
                      {isTrial ? 'Fin de la période d’essai' : 'Prochaine échéance'}
                    </p>
                    <p className="text-sm font-bold text-cockpit-on-surface mt-0.5">
                      {fmtDate(isTrial ? s.trial_ends_at : s.paid_until)}
                    </p>
                    <p className="text-xs text-cockpit-on-surface-variant mt-1">
                      {isTrial
                        ? `Sans offre payée à cette date, votre boutique passe sur ${freeName} et reste en ligne.`
                        : `Sans renouvellement, votre boutique passe sur ${freeName} le ${fmtDate(s.grace_ends_at)}. Elle reste en ligne.`}
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}

          {s.pending_plan_name && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-cockpit-primary-fixed/30 px-4 py-3">
              <p className="text-sm text-cockpit-on-surface">
                <Sparkles className="inline h-4 w-4 mb-0.5 mr-1 text-cockpit-primary-container" />
                {isTrial
                  ? <>Vous avez choisi <strong>{s.pending_plan_name}</strong>. Payez-la avant le {fmtDate(s.trial_ends_at)}&nbsp;: elle prendra le relais à la fin de l’essai.</>
                  : isFree
                    ? <>Vous avez choisi <strong>{s.pending_plan_name}</strong>. Payez-la ci-dessous pour l’activer.</>
                    : <>Passage à <strong>{s.pending_plan_name}</strong> programmé pour votre prochain renouvellement{s.paid_until ? ` (${fmtDate(s.paid_until)})` : ''}.</>}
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

          {vendor.plan_usage && <PlanUsageGauges usage={vendor.plan_usage} planName={s.plan_name} />}

          {plans.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-cockpit-on-surface mb-3">
                {choosing ? 'Choisissez votre offre' : 'Nos offres'}
              </p>
              {upgradeError && <p className="mb-3 text-sm text-cockpit-error">{upgradeError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {plans.map((p) => {
                  const isCurrent = p.code === s.plan;
                  const isPending = p.code === s.pending_plan;
                  const isUpgrade = PLAN_RANK[p.code] > PLAN_RANK[s.plan];
                  const quote = s.upgrade_quotes?.[p.code];
                  // Descente : offre payante inférieure, pendant une période payée.
                  const canDowngrade = !choosing && isPaidActive && !isUpgrade && !isCurrent && p.billing === 'RECURRING';
                  const isSelected = p.code === wanted || p.code === panel?.code;
                  return (
                    <div
                      key={p.code}
                      data-selected={isSelected || undefined}
                      className={`rounded-2xl border p-5 flex flex-col justify-between ${
                        isSelected && !isCurrent
                          ? 'border-cockpit-primary-container ring-2 ring-cockpit-primary-container/60 shadow-md'
                          : isCurrent ? 'border-cockpit-primary-container ring-1 ring-cockpit-primary-container' : 'border-cockpit-outline-variant/30'
                      } bg-cockpit-surface-lowest`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <h3 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">{p.name}</h3>
                          {p.recommended && !isCurrent && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cockpit-primary-fixed/50 text-cockpit-primary-container">
                              Recommandé
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-cockpit-on-surface-variant mb-3">{p.audience}</p>
                        <p className="text-xl font-bold text-cockpit-on-surface">{planPriceLabel(p, 'MONTH')}</p>
                        <p className="text-xs text-cockpit-on-surface-variant mb-3">
                          {p.commission_rate ? `+ ${p.commission_rate} % des ventes en ligne` : 'Sans commission'}
                        </p>
                        <ul className="space-y-1.5 mb-4">
                          {p.highlights.map((h) => (
                            <li key={h} className="flex items-start gap-2 text-xs text-cockpit-on-surface">
                              <Check className="h-3.5 w-3.5 text-cockpit-primary-container shrink-0 mt-0.5" />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      {isCurrent ? (
                        <button type="button" disabled className="w-full py-2.5 rounded-xl text-sm font-semibold bg-cockpit-surface-container text-cockpit-on-surface-variant cursor-default">
                          {isTrial ? 'Essai en cours' : 'Offre en cours'}
                        </button>
                      ) : isPending ? (
                        <button type="button" disabled className="w-full py-2.5 rounded-xl text-sm font-semibold bg-cockpit-primary-fixed/40 text-cockpit-primary-container cursor-default">
                          {choosing ? 'Choisie' : 'Programmé'}
                        </button>
                      ) : p.billing === 'FREE' ? (
                        <p className="text-xs text-center text-cockpit-on-surface-variant py-2.5">
                          {isTrial ? 'Après l’essai, sans offre choisie' : 'Si vous ne renouvelez pas'}
                        </p>
                      ) : quote && !choosing ? (
                        <div>
                          <button
                            type="button"
                            onClick={() => openPanel('upgrade', p.code)}
                            className="w-full py-2.5 rounded-xl text-sm font-semibold bg-cockpit-primary-container text-white hover:bg-cockpit-primary transition-colors"
                          >
                            Passer à {p.name} maintenant
                          </button>
                          <p className="mt-2 text-xs text-center text-cockpit-on-surface-variant">
                            {fmt(quote.amount)} FCFA pour les {quote.days_left} jours restants, puis {fmt(priceFor(p.code))} FCFA / {periodLabel}
                          </p>
                        </div>
                      ) : canDowngrade ? (
                        <button
                          type="button"
                          onClick={() => openPanel('downgrade', p.code)}
                          disabled={Boolean(s.pending_plan)}
                          className="w-full py-2.5 rounded-xl text-sm font-semibold border border-cockpit-outline-variant/50 text-cockpit-on-surface hover:bg-cockpit-surface-container transition-colors disabled:opacity-50"
                        >
                          Passer à {p.name} au renouvellement ({fmtDate(s.paid_until)})
                        </button>
                      ) : choosing || isUpgrade ? (
                        <button
                          type="button"
                          onClick={() => requestUpgrade(p.code)}
                          disabled={upgradingTo !== null || (!choosing && Boolean(s.pending_plan))}
                          className="w-full py-2.5 rounded-xl text-sm font-semibold bg-cockpit-primary-container text-white hover:bg-cockpit-primary transition-colors disabled:opacity-50"
                        >
                          {upgradingTo === p.code ? 'Un instant…' : choosing ? `Choisir ${p.name}` : `Passer à ${p.name}`}
                        </button>
                      ) : (
                        <p className="text-xs text-center text-cockpit-on-surface-variant py-2.5">
                          Disponible au renouvellement
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {panel && panelPlan && (
            <div
              ref={panelRef}
              data-panel={panel.kind}
              className="scroll-mt-24 rounded-2xl border border-cockpit-primary-container/40 bg-cockpit-surface-lowest p-5"
            >
              {panel.kind === 'upgrade' ? (
                <>
                  <p className="text-sm font-semibold text-cockpit-on-surface">Passer à {panelPlan.name} maintenant</p>
                  {panelQuote ? (
                    <>
                      <div className="mt-4 flex items-end gap-1.5">
                        <span className="text-3xl font-bold text-cockpit-on-surface">{fmt(panelQuote.amount)} FCFA</span>
                      </div>
                      <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                        La différence pour les {panelQuote.days_left} jours restants de votre période. {panelPlan.name}{' '}
                        s’applique dès le paiement ; votre échéance du {fmtDate(s.paid_until)} ne change pas, puis le
                        renouvellement coûte {fmt(priceFor(panelPlan.code))} FCFA / {periodLabel}.
                      </p>
                      {error && <p className="mt-3 text-sm text-cockpit-error">{error}</p>}
                      <div className="mt-4 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => startUpgrade(panelPlan.code)}
                          disabled={paying}
                          className="inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
                        >
                          {paying && <Loader2 className="h-4 w-4 animate-spin" />}
                          Payer avec Wave
                        </button>
                        <button type="button" onClick={() => setPanel(null)} className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
                          Annuler
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="mt-2 text-sm text-cockpit-on-surface-variant">
                      La montée immédiate n’est plus possible : choisissez l’offre, elle s’appliquera au paiement.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-cockpit-on-surface">
                    Passer à {panelPlan.name} au renouvellement ({fmtDate(s.paid_until)})
                  </p>
                  <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                    Vous gardez {s.plan_name} jusqu’au {fmtDate(s.paid_until)}. Le renouvellement sera facturé
                    {' '}{fmt(priceFor(panelPlan.code))} FCFA / {periodLabel}, au prix de {panelPlan.name}.
                  </p>
                  {previewError && <p className="mt-3 text-sm text-cockpit-error">{previewError}</p>}
                  {!preview && !previewError && <Skeleton className="mt-4 h-16 w-full" />}
                  {preview && (
                    preview.items.length === 0 ? (
                      <p className="mt-4 text-sm text-cockpit-on-surface">
                        Rien ne dépassera : tout ce que vous utilisez tient dans {panelPlan.name}.
                      </p>
                    ) : (
                      <div className="mt-4">
                        <p className="text-sm font-medium text-cockpit-on-surface">Ce qui dépassera avec {panelPlan.name} :</p>
                        <ul className="mt-2 space-y-1.5">
                          {preview.items.map((item) => (
                            <li key={item.key} className="flex items-start gap-2 text-sm text-cockpit-on-surface">
                              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-cockpit-warning" />
                              <span><strong className="font-semibold">{item.label}</strong> : {item.effect}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  )}
                  {upgradeError && <p className="mt-3 text-sm text-cockpit-error">{upgradeError}</p>}
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => confirmDowngrade(panelPlan.code)}
                      disabled={!preview || upgradingTo !== null}
                      className="inline-flex items-center gap-2 rounded-full bg-cockpit-primary-container px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
                    >
                      {upgradingTo === panelPlan.code && <Loader2 className="h-4 w-4 animate-spin" />}
                      Confirmer le passage à {panelPlan.name}
                    </button>
                    <button type="button" onClick={() => setPanel(null)} className="text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
                      Annuler
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {showPayment && (
            <div className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5">
              <p className="text-sm font-semibold text-cockpit-on-surface">{payTitle}</p>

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
                {isTrial && ' La période payée commence à la fin de votre essai.'}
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
          )}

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
