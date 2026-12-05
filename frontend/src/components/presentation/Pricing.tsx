// Tarifs de la page de présentation, lus depuis l'API (loadPlans) : prix,
// avantages et mise en avant viennent des données, jamais du code.

import { Check } from 'lucide-react';
import type { Plan } from '@/src/hooks/usePlans';
import BillingToggle from '@/src/components/presentation/BillingToggle';
import { SignupLink } from '@/src/components/presentation/CtaLinks';
import { monthsOffered, SECTION_IDS } from '@/src/lib/presentation';
import { formatFcfa } from '@/src/lib/shopSite';

function Price({ amount, unit }: { amount: number; unit?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5">
      <span className="whitespace-nowrap text-[1.75rem] font-extrabold tabular-nums tracking-tight text-neutral-950">{formatFcfa(amount)}</span>
      {unit && <span className="text-sm text-neutral-500">{unit}</span>}
    </p>
  );
}

/** Prix d'un abonnement ; data-price dit dans quel mode (mensuel, annuel) il s'affiche. */
function PlanPrice({ plan }: { plan: Plan }) {
  if (plan.billing === 'FREE') {
    return (
      <div>
        <p className="text-[1.75rem] font-extrabold tracking-tight text-neutral-950">Gratuit</p>
        <p className="mt-1 text-sm text-neutral-500">{plan.commission_rate} % des ventes en ligne</p>
      </div>
    );
  }
  const offered = monthsOffered(plan);
  return (
    <div>
      <div data-price={offered ? 'month' : undefined}>
        <Price amount={plan.price_month ?? 0} unit="/ mois" />
        {!offered && <p data-price="year" className="mt-1 text-sm text-neutral-500">abonnement mensuel seulement</p>}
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
      <h3 className="text-xl font-bold text-neutral-950">{plan.name}</h3>
      <p className="mt-1 text-[15px] text-neutral-600">{plan.tagline}</p>
      <div className="mt-6 min-h-[5.5rem]">
        <PlanPrice plan={plan} />
      </div>
      <ul className="mt-2 space-y-1 text-sm text-neutral-700">
        {plan.commission_rate > 0 && <li className="font-medium">{plan.commission_rate} % sur chaque vente enregistrée</li>}
        {plan.trial_days > 0 && <li className="font-medium">{plan.trial_days} jours d&apos;essai</li>}
      </ul>
      <ul className="mb-8 mt-5 space-y-2.5 border-t border-neutral-200 pt-5">
        {plan.highlights.map((highlight) => (
          <li key={highlight} className="flex items-start gap-2.5 text-[15px] text-neutral-700">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-zayan" aria-hidden />
            {highlight}
          </li>
        ))}
      </ul>
      <SignupLink tone={plan.recommended ? 'light' : 'outline'} label={`Choisir ${plan.name}`} className="mt-auto w-full" />
    </li>
  );
}

export default function Pricing({ plans }: { plans: Plan[] | null }) {
  return (
    <section id={SECTION_IDS.pricing} className="scroll-mt-16 bg-zayan-soft px-5 py-20 md:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-balance text-3xl font-extrabold tracking-tight text-neutral-950 md:text-5xl">Un abonnement à la taille de votre boutique.</h2>
          <p className="mt-4 text-lg text-neutral-600">Payez avec Wave. Passez à l&apos;abonnement supérieur quand votre boutique grandit.</p>
        </div>

        {plans && plans.length > 0 ? (
          <div className="mt-10">
            <BillingToggle>
              <ul className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                {plans.map((plan) => <PlanCard key={plan.code} plan={plan} />)}
              </ul>
            </BillingToggle>
          </div>
        ) : (
          <div className="mt-10 text-center">
            <p className="text-lg text-neutral-700">Découvrez nos abonnements à l&apos;inscription.</p>
            <SignupLink className="mt-6" />
          </div>
        )}
      </div>
    </section>
  );
}
