'use client';

import Link from 'next/link';
import { Lock } from 'lucide-react';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { usePlans, type Plan } from '@/src/hooks/usePlans';
import { useVendor } from '@/src/hooks/useVendor';
import { LIMIT_NOUNS, requiredPlan, type PlanFeatureKey } from '@/src/lib/planLimits';
import { formatFcfa } from '@/src/lib/shopSite';
import { vendorHref } from '@/src/lib/shopUrl';

type LimitKey = 'products' | 'stock_locations';

// Ce que la page garde quand l'offre ne contient plus la fonction.
const READ_ONLY: Record<Exclude<PlanFeatureKey, 'pos'>, { phrase: string; what: string }> = {
  clients_page: { phrase: 'La page Clients est incluse', what: 'vos clients' },
  invoicing: { phrase: 'La facturation est incluse', what: 'vos factures et devis' },
  expenses: { phrase: 'Le suivi des dépenses est inclus', what: 'vos dépenses' },
};

const KEPT: Record<LimitKey, string> = {
  products: 'Vos produits restent en ligne',
  stock_locations: 'Vos emplacements restent utilisables',
};

interface PlanLockedBannerProps {
  /** Fonction absente de l'offre : page en lecture seule (ou caisse expliquée). */
  feature?: PlanFeatureKey;
  /** Limite dépassée (après une descente) : bandeau de dépassement. */
  limitKey?: LimitKey;
}

/**
 * Bandeau en tête des pages que l'offre limite. Ne rend rien quand l'offre
 * contient la fonction et qu'il reste de la place.
 */
const PlanLockedBanner = ({ feature, limitKey }: PlanLockedBannerProps) => {
  const { vendor } = useVendor();
  const { plans } = usePlans();
  if (!vendor) return null;

  const isOwner = Boolean(vendor.my_permissions?.is_owner);
  const planName = vendor.plan_info.name;
  let message: string | null = null;
  let upgrade: Plan | null = null;

  if (feature && !vendor.plan_features[feature]) {
    upgrade = requiredPlan(plans, feature);
    if (feature === 'pos') {
      return <PosExplained plan={upgrade} current={planName} isOwner={isOwner} />;
    }
    const { phrase, what } = READ_ONLY[feature];
    message = `${phrase} dans ${upgrade?.name ?? 'une offre supérieure'}. Avec ${planName}, vous pouvez consulter ${what}, mais pas en ajouter ni en modifier : la page est en lecture seule.`;
  } else if (limitKey) {
    const entry = vendor.plan_usage?.[limitKey];
    if (!entry || entry.limit === null || entry.used <= entry.limit) return null;
    const nouns = LIMIT_NOUNS[limitKey];
    upgrade = requiredPlan(plans, limitKey, entry.used + 1);
    message = `Vous avez ${entry.used} ${nouns.plural} et ${planName} en permet ${entry.limit}. ${KEPT[limitKey]}, mais vous ne pouvez plus en ajouter.`;
  }
  if (!message) return null;

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border border-cockpit-primary-container/30 bg-cockpit-primary-fixed/30 px-4 py-3 font-cockpit-body sm:flex-row sm:items-center">
      <Lock className="hidden h-4 w-4 shrink-0 text-cockpit-primary-container sm:block" aria-hidden />
      <p className="flex-1 text-sm text-cockpit-on-surface">{message}</p>
      <UpgradeAction plan={upgrade} isOwner={isOwner} />
    </div>
  );
};

const UpgradeAction = ({ plan, isOwner }: { plan: Plan | null; isOwner: boolean }) => {
  if (!plan) return null;
  if (!isOwner) {
    return <p className="text-sm text-cockpit-on-surface-variant sm:max-w-52">Voyez avec la propriétaire pour passer à {plan.name}.</p>;
  }
  return (
    <CockpitButton asChild size="sm" className="shrink-0 self-start sm:self-auto">
      <Link href={vendorHref(`/vendeur/abonnement?offre=${plan.code}`)}>Choisir {plan.name}</Link>
    </CockpitButton>
  );
};

/** La caisse n'a rien à montrer en lecture seule : la page dit ce qu'elle fait. */
const PosExplained = ({ plan, current, isOwner }: { plan: Plan | null; current: string; isOwner: boolean }) => (
  <div className="mx-auto max-w-xl rounded-2xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest p-6 font-cockpit-body sm:p-8">
    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-cockpit-primary-fixed/60">
      <Lock className="h-5 w-5 text-cockpit-primary-container" aria-hidden />
    </span>
    <h1 className="mt-4 font-cockpit-display text-2xl font-bold text-cockpit-on-surface">
      La caisse n&apos;est pas incluse dans {current}
    </h1>
    <p className="mt-2 text-sm leading-relaxed text-cockpit-on-surface-variant">
      Avec la caisse, vous enregistrez les ventes faites dans votre boutique, vous imprimez les reçus et votre stock
      se met à jour tout seul.
      {plan && plan.price_month !== null && (
        <> Elle est incluse dans {plan.name}, à partir de {formatFcfa(plan.price_month)} par mois.</>
      )}
    </p>
    <div className="mt-5">
      <UpgradeAction plan={plan} isOwner={isOwner} />
    </div>
  </div>
);

export default PlanLockedBanner;
