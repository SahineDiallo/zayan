// Tarifs de la page de présentation, lus depuis l'API (loadPlans) : prix,
// essai, seuil Jànq-bi/Lingeer, avantages et comparatif viennent des données,
// jamais du code.

import { Check } from 'lucide-react';
import type { Plan } from '@/src/hooks/usePlans';
import BillingToggle from '@/src/components/presentation/BillingToggle';
import { SignupLink } from '@/src/components/presentation/CtaLinks';
import PlanComparison from '@/src/components/presentation/PlanComparison';
import Carousel from '@/src/components/ui/Carousel';
import { breakEvenFcfa } from '@/src/lib/offers';
import { monthsOffered, SECTION_IDS } from '@/src/lib/presentation';
import { formatFcfa } from '@/src/lib/shopSite';

function Price({ amount, unit }: { amount: number; unit?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5">
      <span className="whitespace-nowrap text-[1.75rem] font-extrabold tabular-nums tracking-tight text-zayan-night">{formatFcfa(amount)}</span>
      {unit && <span className="text-sm text-ink-muted">{unit}</span>}
    </p>
  );
}

/** Prix d'un abonnement ; data-price dit dans quel mode (mensuel, annuel) il s'affiche. */
function PlanPrice({ plan }: { plan: Plan }) {
  if (plan.billing === 'FREE') {
    return (
      <div>
        <p className="text-[1.75rem] font-extrabold tracking-tight text-zayan-night">Gratuit</p>
        <p className="mt-1 text-sm text-ink-muted">{plan.commission_rate} % des ventes en ligne</p>
      </div>
    );
  }
  const offered = monthsOffered(plan);
  return (
    <div>
      <div data-price={offered ? 'month' : undefined}>
        <Price amount={plan.price_month ?? 0} unit="/ mois" />
        {!offered && <p data-price="year" className="mt-1 text-sm text-ink-muted">abonnement mensuel seulement</p>}
      </div>
      {offered && plan.price_year && (
        <div data-price="year">
          <Price amount={plan.price_year} unit="/ an" />
          <p className="mt-1 inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700">
            {offered} mois offert{offered > 1 ? 's' : ''}
          </p>
        </div>
      )}
    </div>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  return (
    <li
      data-plan={plan.code}
      className={`relative flex flex-col rounded-3xl bg-white p-7 ${plan.recommended ? 'ring-2 ring-zayan shadow-[0_30px_70px_-35px_rgba(155,7,98,0.55)]' : 'ring-1 ring-neutral-200'}`}
    >
      {plan.recommended && (
        <span className="absolute -top-3 left-7 rounded-full bg-zayan px-3 py-1 text-xs font-bold text-white">Recommandé</span>
      )}
      <h3 className="font-display text-2xl font-normal text-zayan-night leading-[1.05]">{plan.name}</h3>
      <p className="mt-1 text-[15px] text-ink-soft">{plan.audience}</p>
      <div className="mt-6 min-h-[5.5rem]">
        <PlanPrice plan={plan} />
      </div>
      <ul className="mb-8 mt-3 space-y-2.5 border-t border-neutral-200 pt-5">
        {plan.highlights.map((highlight) => (
          <li key={highlight} className="flex items-start gap-2.5 text-[15px] text-ink-soft">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-zayan" aria-hidden />
            {highlight}
          </li>
        ))}
      </ul>
      <SignupLink tone={plan.recommended ? 'light' : 'outline'} label="Commencer" className="mt-auto w-full" />
    </li>
  );
}

export default function Pricing({ plans }: { plans: Plan[] | null }) {
  const trialPlan = plans?.find((p) => p.code === p.trial_plan);
  const freePlan = plans?.find((p) => p.billing === 'FREE');
  const entryPlan = plans?.find((p) => p.code === 'LINGUERE');
  const breakEven = plans ? breakEvenFcfa(plans) : null;
  return (
    <section id={SECTION_IDS.pricing} className="scroll-mt-16 bg-white px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-display text-balance text-[2.375rem] font-normal tracking-[-0.01em] text-zayan-night md:text-[3.5rem] leading-[1.05]">Une offre pour chaque étape de votre boutique.</h2>
          <p className="mt-4 text-pretty text-lg text-ink-soft">
            {trialPlan && freePlan
              ? `${trialPlan.trial_days} jours de ${trialPlan.name} offerts à l’inscription. Ensuite, vous choisissez votre offre, ou vous restez sur ${freePlan.name}, gratuite.`
              : 'Payez avec Wave. Passez à l’offre supérieure quand votre boutique grandit.'}
          </p>
        </div>

        {plans && plans.length > 0 ? (
          <div className="mt-10">
            <BillingToggle>
              <Carousel label="Offres" from="md" bleed="px-5" className="mt-12" listClassName="md:grid-cols-2 md:gap-6 lg:grid-cols-4">
                {plans.map((plan) => <PlanCard key={plan.code} plan={plan} />)}
              </Carousel>
            </BillingToggle>
            {breakEven != null && freePlan && entryPlan && (
              <p className="mx-auto mt-10 max-w-2xl text-pretty text-center text-[17px] text-ink-soft">
                Au-delà de <strong className="whitespace-nowrap font-semibold text-zayan-night">{formatFcfa(breakEven)}</strong> de
                ventes en ligne par mois, {entryPlan.name} vous coûte moins cher que la commission de {freePlan.name}.
              </p>
            )}
            <PlanComparison plans={plans} />
          </div>
        ) : (
          <div className="mt-10 text-center">
            <p className="text-lg text-ink-soft">Découvrez nos abonnements à l’inscription.</p>
            <SignupLink className="mt-6" />
          </div>
        )}
      </div>
    </section>
  );
}
