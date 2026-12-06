// Limites des offres côté interface. Le serveur décide (403 plan_limit,
// vendors/entitlements.py) ; l'espace reprend ses phrases pour bloquer
// d'avance les boutons qu'il sait refusés, avec le même message de montée.
import type { Plan, PlanCode } from '@/src/hooks/usePlans';
import type { Vendor } from '@/src/hooks/useVendor';

export const PLAN_LIMIT_EVENT = 'zayan:plan-limit';

export interface PlanLimitBody {
  code: 'plan_limit';
  detail: string;
  kind: 'feature' | 'limit';
  key: string;
  limit: number | null;
  used: number | null;
  required_plan: PlanCode | null;
  required_plan_name: string | null;
  required_plan_price_month: number | null;
}

export const isPlanLimitBody = (body: unknown): body is PlanLimitBody =>
  typeof body === 'object' && body !== null && (body as { code?: unknown }).code === 'plan_limit';

export const isStaffSuspendedBody = (body: unknown): body is { code: 'staff_suspended'; detail: string } =>
  typeof body === 'object' && body !== null && (body as { code?: unknown }).code === 'staff_suspended';

/** Ouvre le message de montée (PlanUpgradePrompt, monté dans l'espace). */
export const openPlanPrompt = (body: PlanLimitBody) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PLAN_LIMIT_EVENT, { detail: body }));
};

export type PlanFeatureKey = 'pos' | 'clients_page' | 'invoicing' | 'expenses';
export type PlanUsageKey = 'products' | 'staff_seats' | 'stock_locations' | 'assistant_messages';

// Mêmes phrases que FEATURE_PHRASES et LIMIT_NOUNS côté serveur.
const FEATURE_PHRASES: Record<PlanFeatureKey, string> = {
  pos: 'La caisse est incluse',
  clients_page: 'La page Clients est incluse',
  invoicing: 'La facturation est incluse',
  expenses: 'Le suivi des dépenses est inclus',
};

export const LIMIT_NOUNS: Record<string, { plural: string; singular: string; zero: string }> = {
  products: { plural: 'produits', singular: 'produit', zero: 'aucun produit' },
  staff_seats: { plural: 'employés', singular: 'employé', zero: 'aucun employé' },
  stock_locations: { plural: 'emplacements de stock', singular: 'emplacement de stock', zero: 'aucun emplacement de stock' },
};

/** La plus petite offre qui lève la limite, dans l'ordre de la grille. */
export const requiredPlan = (plans: Plan[], key: string, needed = 1): Plan | null =>
  plans.find((plan) => {
    if (key in plan.features) return Boolean(plan.features[key as keyof Plan['features']]);
    const limit = plan.limits[key as keyof Plan['limits']];
    return limit === null || (typeof limit === 'number' && limit >= needed);
  }) ?? null;

const withPlan = (plan: Plan | null) => ({
  required_plan: plan?.code ?? null,
  required_plan_name: plan?.name ?? null,
  required_plan_price_month: plan?.price_month ?? null,
});

export const featureBody = (plans: Plan[], key: PlanFeatureKey): PlanLimitBody => {
  const plan = requiredPlan(plans, key);
  return {
    code: 'plan_limit',
    detail: `${FEATURE_PHRASES[key]} dans ${plan?.name ?? 'une offre supérieure'}.`,
    kind: 'feature', key, limit: null, used: null, ...withPlan(plan),
  };
};

export const limitBody = (vendor: Vendor, plans: Plan[], key: PlanUsageKey, adding = 1): PlanLimitBody => {
  const { used, limit } = vendor.plan_usage[key];
  const nouns = LIMIT_NOUNS[key];
  const name = vendor.plan_info.name;
  const detail = !nouns
    ? `Votre offre ${name} a atteint sa limite.`
    : limit === 0
      ? `Votre offre ${name} ne comprend ${nouns.zero}.`
      : `Votre offre ${name} permet ${limit} ${limit === 1 ? nouns.singular : nouns.plural}.`;
  return {
    code: 'plan_limit', detail, kind: 'limit', key, limit, used,
    ...withPlan(requiredPlan(plans, key, used + adding)),
  };
};

export const isFull = (vendor: Vendor, key: PlanUsageKey) => {
  const entry = vendor.plan_usage?.[key];
  return Boolean(entry && entry.limit !== null && entry.used >= entry.limit);
};
