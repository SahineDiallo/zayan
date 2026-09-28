'use client';

import { useState } from 'react';
import { Check, Crown, Loader2, Sparkles } from 'lucide-react';
import type { BillingPeriod, Plan, PlanCode } from '@/src/hooks/usePlans';

const fmt = (n: number) => n.toLocaleString('fr-FR');

interface PlanSelectorProps {
  plans: Plan[];
  onSelect: (code: PlanCode, billing: BillingPeriod) => void;
  pendingCode?: PlanCode | null;
}

const PlanSelector = ({ plans, onSelect, pendingCode }: PlanSelectorProps) => {
  const [billing, setBilling] = useState<BillingPeriod>('MONTH');
  const anyAnnual = plans.some((p) => p.price_year != null);

  return (
    <div className="font-cockpit-body">
      <div className="text-center">
        <h2 className="font-cockpit-display text-2xl md:text-3xl font-bold text-cockpit-on-surface">Choisissez votre offre</h2>
        <p className="mt-2 text-cockpit-on-surface-variant">
          7 jours d&apos;essai gratuit sur les offres avec abonnement. Jànq-bi&nbsp;: inscription unique, puis commission à la vente.
        </p>
      </div>

      {anyAnnual && (
        <div className="mt-6 flex justify-center">
          <div className="inline-flex rounded-full border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest p-1 text-sm font-semibold">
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
                {b === 'YEAR' && (
                  <span className="ml-1.5 text-xs font-medium opacity-90">jusqu&apos;à 2 mois offerts</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const gold = plan.accent === 'gold';
          const featured = plan.recommended;
          const once = plan.billing === 'ONCE';
          const annualHere = !once && billing === 'YEAR' && plan.price_year != null;
          const displayPrice = once
            ? plan.price_once ?? 0
            : annualHere
              ? plan.price_year!
              : plan.price_month ?? 0;
          const perMonthAnnual =
            annualHere && plan.annual_months_billed
              ? Math.round(plan.price_year! / 12)
              : null;
          const isPending = pendingCode === plan.code;

          return (
            <div
              key={plan.code}
              className={`relative flex flex-col rounded-2xl border bg-cockpit-surface-lowest p-6 transition-shadow ${
                featured
                  ? 'border-cockpit-primary-container ring-1 ring-cockpit-primary-container shadow-lg lg:-my-2 lg:pb-8 lg:pt-8'
                  : gold
                    ? 'border-amber-300'
                    : 'border-cockpit-outline-variant/40'
              }`}
            >
              {featured && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-cockpit-primary-container px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
                  Recommandé
                </span>
              )}

              <div className="flex items-center gap-2">
                {gold ? (
                  <Crown className="h-5 w-5 text-amber-500" />
                ) : (
                  <Sparkles className="h-5 w-5 text-cockpit-primary-container" />
                )}
                <h3 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">{plan.name}</h3>
              </div>
              <p className="mt-1 text-sm text-cockpit-on-surface-variant">{plan.tagline}</p>

              <div className="mt-5">
                <div className="flex items-end gap-1.5">
                  <span className="font-cockpit-display text-3xl font-bold text-cockpit-on-surface">{fmt(displayPrice)}</span>
                  <span className="pb-1 text-sm text-cockpit-on-surface-variant">
                    FCFA{once ? ' une fois' : annualHere ? ' /an' : ' /mois'}
                  </span>
                </div>
                {once ? (
                  <p className="mt-1 text-xs font-medium text-cockpit-primary-container">
                    + {plan.commission_rate}% par vente · aucun abonnement
                  </p>
                ) : perMonthAnnual ? (
                  <p className="mt-1 text-xs font-medium text-cockpit-primary-container">
                    ≈ {fmt(perMonthAnnual)} FCFA/mois · {12 - (plan.annual_months_billed ?? 12)} mois offerts
                  </p>
                ) : billing === 'YEAR' && plan.price_year == null ? (
                  <p className="mt-1 text-xs text-cockpit-on-surface-variant">Mensuel uniquement</p>
                ) : (
                  <p className="mt-1 text-xs text-cockpit-on-surface-variant">7 jours d&apos;essai gratuit</p>
                )}
              </div>

              <ul className="mt-5 space-y-2.5">
                {plan.highlights.map((h) => (
                  <li key={h} className="flex gap-2.5 text-sm text-cockpit-on-surface">
                    <Check className={`mt-0.5 h-4 w-4 shrink-0 ${gold ? 'text-amber-500' : 'text-cockpit-primary-container'}`} />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>

              <p className="mt-4 text-xs text-cockpit-on-surface-variant">Support : {plan.support}</p>

              <button
                type="button"
                onClick={() => onSelect(plan.code, billing)}
                disabled={Boolean(pendingCode)}
                className={`mt-6 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 ${
                  featured
                    ? 'bg-cockpit-primary-container text-white hover:bg-cockpit-primary'
                    : gold
                      ? 'border border-amber-400 text-amber-700 hover:bg-amber-50'
                      : 'border border-cockpit-outline-variant/50 text-cockpit-on-surface hover:bg-cockpit-surface-container'
                }`}
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Choisir {plan.name}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PlanSelector;
