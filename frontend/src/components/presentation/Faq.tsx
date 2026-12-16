// Questions fréquentes, en <details> (sans JavaScript). Chaque réponse suit
// le fonctionnement réel : vendors/plans.py (essai, Jànq-bi, commission,
// thèmes par offre),
// check_subscriptions.py (fin d'essai, non-renouvellement → Jànq-bi),
// subscription_views.py (changement d'offre), catalog/whatsapp_views.py
// (numéro reconnu par l'assistant). Taux et seuil viennent de l'API.

import { Plus } from 'lucide-react';
import type { Plan } from '@/src/hooks/usePlans';
import { breakEvenFcfa } from '@/src/lib/offers';
import { VITRINE } from '@/src/components/presentation/vitrine';
import { SECTION_IDS } from '@/src/lib/presentation';
import { formatFcfa } from '@/src/lib/shopSite';
import { faqJsonLd } from '@/src/lib/accueil/seo';

function freePlanAnswer(plans: Plan[] | null): string {
  const free = plans?.find((p) => p.billing === 'FREE');
  const entry = plans?.find((p) => p.code === 'LINGUERE');
  const breakEven = plans ? breakEvenFcfa(plans) : null;
  const rate = free ? `une commission de ${free.commission_rate} %` : 'une commission';
  const threshold = breakEven != null && entry
    ? ` Au-delà de ${formatFcfa(breakEven)} de ventes en ligne par mois, ${entry.name} vous coûte moins cher.`
    : '';
  return `Oui. Jànq-bi ne coûte rien chaque mois : Zayan prend ${rate} sur vos ventes en ligne, retenue au moment du reversement Wave.${threshold}`;
}

function questions(plans: Plan[] | null) {
  return [
    {
      q: 'Comment créer ma boutique ?',
      a: 'Avec votre compte Google ou votre adresse e-mail. L’assistant vous pose ensuite quatre questions : le nom de votre boutique, ce que vous vendez, le thème et vos numéros. Votre site est alors en ligne.',
    },
    {
      q: 'Quelle sera l’adresse de mon site ?',
      a: 'Elle part du nom de votre boutique, par exemple atelier-nafi.zayan-sn.com. Zayan vérifie qu’elle est libre à l’inscription.',
    },
    {
      q: 'Quels thèmes pour mon site ?',
      a: 'Cinq thèmes : Karité, Bissap, Saloum, Teranga et Thiouraye. Pendant l’essai, vous avez les cinq. Ensuite, Karité et Teranga sont inclus dans toutes les offres, Bissap et Thiouraye à partir de Lingeer et Saloum à partir de Dalincor.',
    },
    {
      q: 'Comment mes clients paient-ils ?',
      a: 'Avec Wave ou à la livraison. Sur Jànq-bi, seulement avec Wave.',
    },
    {
      q: 'Comment marche l’essai de 30 jours ?',
      a: 'Toute nouvelle boutique profite de 30 jours de Dalincor, notre offre recommandée, sans rien payer à l’inscription : caisse, équipe, dépenses et bénéfice. Vous découvrez Zayan avec votre propre boutique avant de choisir.',
    },
    {
      q: 'Que se passe-t-il à la fin de l’essai ?',
      a: 'Avant la fin de l’essai, vous choisissez votre offre et la payez avec Wave : la période payée commence à la fin de l’essai, vous ne perdez aucun jour. Sans choix, votre boutique passe sur Jànq-bi, gratuite, et reste en ligne.',
    },
    { q: 'Jànq-bi est-elle vraiment gratuite ?', a: freePlanAnswer(plans) },
    {
      q: 'Comment payer mon abonnement ?',
      a: 'Avec Wave. Il n’y a pas de prélèvement automatique : vous renouvelez depuis votre espace, et un rappel vous prévient avant l’échéance.',
    },
    {
      q: 'Que se passe-t-il si je ne renouvelle pas ?',
      a: 'Après un délai de grâce, votre boutique passe sur Jànq-bi : elle reste en ligne et garde ses produits et ses données. Vous reprenez un abonnement quand vous voulez.',
    },
    {
      q: 'Puis-je changer d’offre ?',
      a: 'Oui. Pendant l’essai ou sur Jànq-bi, vous choisissez n’importe quel abonnement depuis votre espace. Avec un abonnement, vous pouvez passer à une offre supérieure : elle s’applique à votre prochain renouvellement.',
    },
    {
      q: 'Comment marche l’assistant WhatsApp ?',
      a: 'Écrivez-lui ou envoyez un vocal, en français ou en wolof, depuis le numéro WhatsApp enregistré pour votre boutique. Il vous répond en français, et vous demande toujours confirmation avant d’enregistrer quoi que ce soit.',
    },
  ];
}

export default function Faq({ plans }: { plans: Plan[] | null }) {
  const items = questions(plans);
  return (
    <section id={SECTION_IDS.faq} className={`scroll-mt-16 bg-zayan-soft px-5 py-20 md:py-28 ${VITRINE}`}>
      <div className="mx-auto max-w-3xl">
        <h2 className="font-display text-balance text-center text-[2.375rem] font-normal tracking-[-0.01em] text-zayan-night md:text-[3.5rem] leading-[1.05]">Questions fréquentes</h2>
        <div className="mt-12 divide-y divide-neutral-200 border-y border-neutral-200">
          {items.map(({ q, a }) => (
            <details key={q} className="group py-1">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-3 text-left text-[17px] font-semibold text-zayan-night focus-visible:outline-2 focus-visible:outline-zayan [&::-webkit-details-marker]:hidden">
                {q}
                <Plus className="h-5 w-5 shrink-0 text-zayan transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden />
              </summary>
              <p className="pb-5 pr-9 text-[16px] leading-relaxed text-ink-soft">{a}</p>
            </details>
          ))}
        </div>
      </div>
      {/* FAQ structurée pour les moteurs de recherche (schema.org FAQPage). */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd(items) }} />
    </section>
  );
}
