// Calculs d'affichage des offres, tirés de GET /api/plans/ : aucun prix ni
// taux écrit ici (la grille vit dans vendors/plans.py).

import type { Plan } from '@/src/hooks/usePlans';
import { formatFcfa } from '@/src/lib/shopSite';

/**
 * Ventes en ligne mensuelles au-delà desquelles Lingeer coûte moins cher que
 * la commission de Jànq-bi : prix mensuel de Lingeer × 100 ÷ taux de Jànq-bi
 * (7 500 × 100 ÷ 5 = 150 000). null si une valeur manque.
 */
export function breakEvenFcfa(plans: Plan[]): number | null {
  const free = plans.find((plan) => plan.billing === 'FREE');
  const entry = plans.find((plan) => plan.code === 'LINGUERE');
  if (!free?.commission_rate || !entry?.price_month) return null;
  return Math.round((entry.price_month * 100) / free.commission_rate);
}

/** « Gratuit », « 7 500 FCFA / mois », « 75 000 FCFA / an ». */
export function planPriceLabel(plan: Plan, period: 'MONTH' | 'YEAR'): string {
  if (plan.billing === 'FREE') return 'Gratuit';
  const amount = period === 'YEAR' ? plan.price_year : plan.price_month;
  if (amount == null) return '—';
  return `${formatFcfa(amount)} / ${period === 'YEAR' ? 'an' : 'mois'}`;
}
