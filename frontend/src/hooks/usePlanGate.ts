import { usePlans } from '@/src/hooks/usePlans';
import { useVendor } from '@/src/hooks/useVendor';
import {
  featureBody, isFull, limitBody, openPlanPrompt, type PlanFeatureKey, type PlanUsageKey,
} from '@/src/lib/planLimits';

/**
 * Bloque d'avance un bouton que l'offre ne permet pas : au lieu d'ouvrir un
 * formulaire que le serveur refusera, il ouvre le message de montée.
 */
export function usePlanGate() {
  const { vendor, refresh } = useVendor();
  const { plans } = usePlans();

  const hasFeature = (key: PlanFeatureKey) => Boolean(vendor?.plan_features[key]);

  /** Lance `action` si l'offre contient la fonction, sinon le message de montée. */
  const withFeature = (key: PlanFeatureKey, action: () => void) => () => {
    if (!vendor || hasFeature(key)) action();
    else openPlanPrompt(featureBody(plans, key));
  };

  /**
   * Lance `action` s'il reste de la place. L'usage gardé en cache peut être
   * ancien (un produit supprimé depuis) : on le relit avant de refuser.
   */
  const withRoom = async (key: PlanUsageKey, action: () => void) => {
    if (!vendor || !isFull(vendor, key)) return action();
    const fresh = (await refresh()) ?? vendor;
    if (!isFull(fresh, key)) return action();
    openPlanPrompt(limitBody(fresh, plans, key));
  };

  return { hasFeature, withFeature, withRoom, isFull: (key: PlanUsageKey) => Boolean(vendor && isFull(vendor, key)) };
}
